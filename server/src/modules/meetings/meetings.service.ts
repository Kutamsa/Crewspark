import { Injectable, NotFoundException, OnModuleInit, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import { Meeting, MeetingStatus } from './schemas/meeting.schema.js';
import {
  MeetingNotification,
  NotificationType,
} from './schemas/notification.schema.js';
import { CreateMeetingDto } from './dto/create-meeting.dto.js';
import { ConversationsService } from '../conversations/conversations.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { MessagingGateway } from '../socket/messaging.gateway.js';
import { ConversationType } from '../conversations/schemas/conversation.schema.js';
import { MessageType } from '../messages/schemas/message.schema.js';
import { EmailService } from '../../infrastructure/mail/email.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

@Injectable()
export class MeetingsService implements OnModuleInit {
  private conversationsService: ConversationsService;
  private messagesService: MessagesService;
  private messagingGateway: MessagingGateway;

  constructor(
    @InjectModel(Meeting.name) private meetingModel: Model<Meeting>,
    @InjectModel(MeetingNotification.name)
    private notificationModel: Model<MeetingNotification>,
    private configService: ConfigService,
    private moduleRef: ModuleRef,
    private emailService: EmailService,
    private activityService: ActivityService,
    private notificationsService: NotificationsService,
  ) {}

  onModuleInit() {
    this.conversationsService = this.moduleRef.get(ConversationsService, {
      strict: false,
    });
    this.messagesService = this.moduleRef.get(MessagesService, {
      strict: false,
    });
    this.messagingGateway = this.moduleRef.get(MessagingGateway, {
      strict: false,
    });
  }

  async create(dto: CreateMeetingDto, hostId: string): Promise<Meeting> {
    if (new Date(dto.startTime) < new Date()) {
      throw new BadRequestException(
        'Meeting cannot be scheduled in the past.',
      );
    }
    const roomId = uuidv4();
    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3000';
    const meetingLink = `${frontendUrl}/dashboard/meet/meeting:${roomId}`;

    // 1. Uniquely identify all participants (including host)
    const allParticipantIds = Array.from(
      new Set(
        [...(dto.participantIds || []), hostId].map((id) => id.toString()),
      ),
    );

    const meeting = await this.meetingModel.create({
      title: dto.title,
      description: dto.description,
      hostId: new Types.ObjectId(hostId),
      participants: allParticipantIds.map((id) => new Types.ObjectId(id)),
      startTime: new Date(dto.startTime),
      endTime: new Date(dto.endTime),
      roomId,
      meetingLink,
      status: MeetingStatus.SCHEDULED,
    });

    const populatedMeeting = (await this.meetingModel
      .findById(meeting._id)
      .populate('hostId', 'firstName lastName avatar email')
      .populate('participants', 'firstName lastName avatar email')
      .exec()) as any;

    const otherParticipantIds = allParticipantIds.filter(
      (id) => id !== hostId.toString(),
    );

    // ───── INVITATION NOTIFICATION FLOW (Parallelized for Speed) ─────
    const meetingInviteData = {
      type: 'meeting_invite',
      meetingId: meeting._id.toString(),
      title: dto.title,
      description: dto.description || '',
      startTime: dto.startTime,
      endTime: dto.endTime,
      meetingLink,
      roomId,
      hostId,
    };

    const inviteContent = JSON.stringify(meetingInviteData);

    // Define non-blocking parallel tasks
    const notificationTasks: Promise<any>[] = [];

    // 1. CHAT INVITATIONS (Parallel)
    console.log(
      `[MeetingsService] Processing chat notifications for ${otherParticipantIds.length} participants`,
    );

    if (dto.conversationId) {
      // Case A: Schedule from an existing conversation (Commonly from ChatOptions)
      notificationTasks.push(
        (async () => {
          try {
            console.log(
              `[MeetingsService] Sending invite to existing conversation: ${dto.conversationId}`,
            );
            const savedMessage = await this.messagesService.create(
              {
                conversationId: dto.conversationId,
                type: MessageType.MEETING_INVITE,
                content: inviteContent,
                meetingId: meeting._id.toString(),
              } as any,
              hostId,
            );

            if (this.messagingGateway?.server) {
              const messageObj = (savedMessage as any).toObject
                ? (savedMessage as any).toObject()
                : savedMessage;
              await this.messagingGateway.broadcastMessage(messageObj);
              console.log(
                `[MeetingsService] Invite message broadcasted to conversation ${dto.conversationId}`,
              );
            }
          } catch (err) {
            console.error(
              `[MeetingsService] Failed to send chat invite to conversation ${dto.conversationId}:`,
              err.message,
            );
          }
        })(),
      );
    } else if (otherParticipantIds.length > 0) {
      // Case B: Schedule from Calendar or with manual participant selection (No fixed conversation)
      if (otherParticipantIds.length === 1) {
        // Send invite to a direct DM
        const participantId = otherParticipantIds[0];
        notificationTasks.push(
          (async () => {
            try {
              const conversation = await this.conversationsService.create(
                {
                  type: ConversationType.DIRECT,
                  participantIds: [participantId],
                },
                hostId,
              );

              const savedMessage = await this.messagesService.create(
                {
                  conversationId: conversation._id.toString(),
                  type: MessageType.MEETING_INVITE,
                  content: inviteContent,
                  meetingId: meeting._id.toString(),
                },
                hostId,
              );

              if (this.messagingGateway) {
                const messageObj = (savedMessage as any).toObject
                  ? (savedMessage as any).toObject()
                  : savedMessage;
                await this.messagingGateway.broadcastMessage(messageObj);
              }
            } catch (err) {
              console.error(
                `[MeetingsService] Failed to send chat invite to participant ${participantId}:`,
                err.message,
              );
            }
          })(),
        );
      } else {
        // For multiple participants, we could either create a new group or send individually
        // Preferred: Create a meeting group since they were all selected together
        notificationTasks.push(
          (async () => {
            try {
              console.log(
                `[MeetingsService] Creating new group chat for scheduled meeting with ${otherParticipantIds.length} users`,
              );
              const conversation = await this.conversationsService.create(
                {
                  type: ConversationType.GROUP,
                  name: `Meeting: ${meeting.title}`,
                  participantIds: otherParticipantIds, // Host added inside conversationsService.create
                  isMeetingGroup: true,
                },
                hostId,
              );

              const savedMessage = await this.messagesService.create(
                {
                  conversationId: conversation._id.toString(),
                  type: MessageType.MEETING_INVITE,
                  content: inviteContent,
                  meetingId: meeting._id.toString(),
                },
                hostId,
              );

              if (this.messagingGateway) {
                const messageObj = (savedMessage as any).toObject
                  ? (savedMessage as any).toObject()
                  : savedMessage;
                await this.messagingGateway.broadcastMessage(messageObj);
              }
            } catch (err) {
              console.error(
                `[MeetingsService] Failed to create group chat for meeting:`,
                err.message,
              );
            }
          })(),
        );
      }
    }

    // 2. EMAIL NOTIFICATIONS (Parallel)
    populatedMeeting.participants.forEach((participant: any) => {
      if (participant._id.toString() !== hostId && participant.email) {
        notificationTasks.push(
          this.emailService
            .sendMeetingInvite(
              participant.email,
              populatedMeeting,
              populatedMeeting.hostId,
            )
            .catch((err) =>
              console.error(
                `[MeetingsService] Email failed for ${participant.email}:`,
                err.message,
              ),
            ),
        );
      }
    });

    // 3. SYSTEM NOTIFICATIONS & ACTIVITY FEED (Parallel)
    for (const participantId of otherParticipantIds) {
      // DB Notification
      notificationTasks.push(
        this.notificationModel
          .create({
            userId: new Types.ObjectId(participantId),
            type: NotificationType.MEETING_SCHEDULED,
            title: 'Meeting Invitation',
            message: `You have been invited to "${dto.title}"`,
            meta: {
              meetingId: meeting._id.toString(),
              startTime: dto.startTime,
              endTime: dto.endTime,
              meetingLink,
            },
            isRead: false,
          })
          .then((notification) => {
            // 4. REAL-TIME CALENDAR UPDATE (Inside the promise after DB creation)
            if (this.messagingGateway?.server) {
              this.messagingGateway.server
                .to(`user_${participantId.toString()}`)
                .emit('meeting:scheduled', {
                  meeting: populatedMeeting,
                  notification: notification?.toObject?.() ?? notification,
                });
            }
          })
          .catch((err) =>
            console.error(
              `[MeetingsService] DB Notification failed for ${participantId}:`,
              err.message,
            ),
          ),
      );

      // Activity Feed Entry
      notificationTasks.push(
        this.activityService
          .create({
            userId: participantId,
            actorId: hostId,
            type: 'meeting_invite',
            entityType: 'meeting',
            entityId: meeting._id.toString(),
            content: dto.title,
            metadata: {
              meetingId: meeting._id.toString(),
              startTime: dto.startTime,
            },
          })
          .catch((err) =>
            console.error(
              `[MeetingsService] Activity feed failed for ${participantId}:`,
              err.message,
            ),
          ),
      );
    }

    // 5. PUSH NOTIFICATIONS (Parallel)
    const hostObj = populatedMeeting.hostId;
    const hostName = hostObj?.firstName
      ? `${hostObj.firstName} ${hostObj.lastName || ''}`.trim()
      : 'Someone';

    notificationTasks.push(
      this.notificationsService
        .sendToUsers(otherParticipantIds, {
          title: `📅 Meeting Invitation from ${hostName}`,
          body: `You've been invited to "${dto.title}" — ${new Date(dto.startTime).toLocaleString()}`,
          type: 'meeting',
          meetingId: meeting._id.toString(),
          entityId: meeting._id.toString(),
        })
        .catch((err) =>
          console.error(
            `[MeetingsService] Push notification failed:`,
            err.message,
          ),
        ),
    );

    // Fire all tasks in parallel!
    // We use Promise.allSettled or just Promise.all depending on if we want to wait for everything.
    // For "instant" response to the user, we could actually NOT await this and just return.
    // But usually it's better to await to ensure everything was at least triggered.
    Promise.all(notificationTasks).catch((err) => {
      console.error(
        '[MeetingsService] One or more notification tasks failed execution',
        err,
      );
    });

    return populatedMeeting;
  }

  async getForUser(userId: string): Promise<Meeting[]> {
    if (!userId || !Types.ObjectId.isValid(userId)) {
      return [];
    }
    try {
      const userObjId = new Types.ObjectId(userId);
      return await this.meetingModel
        .find({
          $or: [{ hostId: userObjId }, { participants: userObjId }],
        })
        .populate('hostId', 'firstName lastName avatar email')
        .populate('participants', 'firstName lastName avatar email')
        .sort({ startTime: 1 })
        .exec();
    } catch (error) {
      console.error('[MeetingsService] getForUser error:', error);
      return [];
    }
  }

  async findById(id: string): Promise<Meeting> {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Invalid meeting ID');
    const meeting = await this.meetingModel
      .findById(id)
      .populate('hostId', 'firstName lastName avatar email')
      .populate('participants', 'firstName lastName avatar email')
      .exec();
    if (!meeting) throw new NotFoundException('Meeting not found');
    return meeting;
  }

  async cancel(id: string, userId: string): Promise<Meeting> {
    const meeting = await this.meetingModel.findById(id).exec();
    if (!meeting) throw new NotFoundException('Meeting not found');

    meeting.status = MeetingStatus.CANCELLED;
    await meeting.save();

    const populatedMeeting = (await this.meetingModel
      .findById(id)
      .populate('hostId', 'firstName lastName avatar email')
      .populate('participants', 'firstName lastName avatar email')
      .exec()) as any;

    // Notify participants
    const participantIds = meeting.participants
      .map((p) => p.toString())
      .filter((p) => p !== userId);

    await Promise.all(
      participantIds.map((participantId) =>
        this.notificationModel.create({
          userId: new Types.ObjectId(participantId),
          type: NotificationType.MEETING_CANCELLED,
          title: 'Meeting Cancelled',
          message: `"${meeting.title}" has been cancelled`,
          meta: { meetingId: id },
          isRead: false,
        }),
      ),
    );

    // ACTIVITY FEED ENTRIES for cancellation
    for (const participantId of participantIds) {
      await this.activityService.create({
        userId: participantId,
        actorId: userId,
        type: 'meeting_update',
        entityType: 'meeting',
        entityId: id,
        content: `Meeting "${meeting.title}" cancelled`,
        metadata: { meetingId: id, status: 'cancelled' },
      });
    }

    if (this.messagingGateway?.server) {
      participantIds.forEach((participantId) => {
        this.messagingGateway.server
          .to(`user_${participantId}`)
          .emit('meeting:cancelled', { meeting: populatedMeeting });
      });
    }

    // Push notification for cancellation
    await this.notificationsService.sendToUsers(participantIds, {
      title: `❌ Meeting Cancelled`,
      body: `"${meeting.title}" has been cancelled`,
      type: 'meeting',
      meetingId: id,
      entityId: id,
    });

    return populatedMeeting;
  }

  async updateStatus(id: string, status: MeetingStatus): Promise<Meeting> {
    const meeting = await this.meetingModel
      .findByIdAndUpdate(id, { status }, { new: true })
      .populate('hostId', 'firstName lastName avatar email')
      .populate('participants', 'firstName lastName avatar email')
      .exec();
    if (!meeting) throw new NotFoundException('Meeting not found');

    const eventName =
      status === MeetingStatus.ONGOING ? 'meeting:started' : 'meeting:updated';
    const participantIds = meeting.participants.map((p: any) =>
      (p._id || p).toString(),
    );

    if (this.messagingGateway?.server) {
      participantIds.forEach((participantId) => {
        this.messagingGateway.server
          .to(`user_${participantId}`)
          .emit(eventName, { meeting });
      });
    }

    return meeting;
  }

  // ── Notifications ──────────────────────────────────────────────────────────

  async getNotifications(userId: string) {
    if (!userId || !Types.ObjectId.isValid(userId)) {
      return [];
    }
    try {
      return await this.notificationModel
        .find({ userId: new Types.ObjectId(userId) })
        .sort({ createdAt: -1 })
        .exec();
    } catch (error) {
      console.error('[MeetingsService] getNotifications error:', error);
      return [];
    }
  }

  async getUnreadCount(userId: string): Promise<number> {
    if (!userId || !Types.ObjectId.isValid(userId)) {
      return 0;
    }
    try {
      return await this.notificationModel.countDocuments({
        userId: new Types.ObjectId(userId),
        isRead: false,
      });
    } catch (error) {
      console.error('[MeetingsService] getUnreadCount error:', error);
      return 0;
    }
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    if (!notificationId || !Types.ObjectId.isValid(notificationId)) {
      return;
    }
    try {
      await this.notificationModel.findByIdAndUpdate(notificationId, {
        isRead: true,
      });
    } catch (error) {
      console.error('[MeetingsService] markNotificationRead error:', error);
    }
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    if (!userId || !Types.ObjectId.isValid(userId)) {
      return;
    }
    try {
      await this.notificationModel.updateMany(
        { userId: new Types.ObjectId(userId) },
        { isRead: true },
      );
    } catch (error) {
      console.error(
        '[MeetingsService] markAllNotificationsRead error:',
        error,
      );
    }
  }
}
