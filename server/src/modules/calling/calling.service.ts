import {
  Injectable,
  OnModuleInit,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ModuleRef } from '@nestjs/core';
import { Call, CallStatus, CallType } from './schemas/call.schema.js';
import { StartCallDto } from './dto/start-call.dto.js';
import { CreateLiveKitRoomDto, LiveKitRoomType } from './dto/livekit.dto.js';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { UsersService } from '../users/users.service.js';
import { MessagingGateway } from '../socket/messaging.gateway.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ConversationsService } from '../conversations/conversations.service.js';

@Injectable()
export class CallingService implements OnModuleInit {
  private roomService: RoomServiceClient;
  private livekitUrl: string;
  private apiKey: string;
  private apiSecret: string;

  constructor(
    @InjectModel(Call.name) private callModel: Model<Call>,
    private configService: ConfigService,
    private usersService: UsersService,
    private moduleRef: ModuleRef,
  ) {}

  onModuleInit() {
    this.livekitUrl =
      this.configService.get<string>('LIVEKIT_HOST') ||
      this.configService.get<string>('LIVEKIT_URL') ||
      '';
    this.apiKey = this.configService.get<string>('LIVEKIT_API_KEY') || '';
    this.apiSecret = this.configService.get<string>('LIVEKIT_API_SECRET') || '';

    if (this.livekitUrl && this.apiKey && this.apiSecret) {
      const httpUrl = this.livekitUrl
        .replace(/^wss:\/\//i, 'https://')
        .replace(/^ws:\/\//i, 'http://');
      this.roomService = new RoomServiceClient(
        httpUrl,
        this.apiKey,
        this.apiSecret,
      );
    }
  }

  // ─── Legacy endpoint (still supported) ────────────────────────────────────
  async startCall(
    startCallDto: StartCallDto,
    userId: string,
  ): Promise<{ call: Call; token: string }> {
    const callerId = Types.ObjectId.isValid(userId)
      ? new Types.ObjectId(userId)
      : null;
    if (!callerId) {
      throw new BadRequestException('Invalid user ID');
    }

    const newCall = new this.callModel({
      ...startCallDto,
      startedBy: callerId,
      participants: [callerId],
      startedAt: new Date(),
    });
    await newCall.save();

    try {
      const conversationsService = this.moduleRef.get(ConversationsService, { strict: false });
      const notificationsService = this.moduleRef.get(NotificationsService, { strict: false });
      
      if (conversationsService && notificationsService && startCallDto.conversationId) {
        const conversation = await conversationsService.findById(startCallDto.conversationId);
        if (conversation && conversation.participants) {
          const caller = await this.usersService.findById(userId);
          const callerName = caller ? `${caller.firstName} ${caller.lastName || ''}`.trim() : 'Someone';
          const callerAvatar = caller?.avatar || '';
          
          const targetIds = conversation.participants
            .map((p: any) => p.toString())
            .filter((p: string) => p !== userId);

          if (targetIds.length > 0) {
            const callTypeTitle = startCallDto.type === CallType.VOICE ? 'Voice' : 'Video';
            await notificationsService.sendToUsers(targetIds, {
              type: 'call',
              title: `Incoming ${callTypeTitle} Call`,
              body: `${callerName} is calling you`,
              callId: newCall._id.toString(),
              callerName,
              callerId: userId,
              callerAvatar,
              conversationId: startCallDto.conversationId,
            }, userId);
          }
        }
      }
    } catch (e) {
      console.error('[Calling] Failed to send FCM call notification:', e);
    }

    const token = await this.createToken(newCall._id.toString(), userId);
    return { call: newCall, token };
  }

  // ─── Manual Notification for Frontend-led calls ───────────────────────────
  async notifyIncomingCall(
    data: { conversationId: string; callees: string[]; callType: string; callId?: string },
    userId: string,
  ) {
    try {
      const notificationsService = this.moduleRef.get(NotificationsService, { strict: false });
      if (!notificationsService) return { success: false, reason: 'No notifications service' };
      
      const caller = await this.usersService.findById(userId);
      const callerName = caller ? `${caller.firstName} ${caller.lastName || ''}`.trim() : 'Someone';
      const callerAvatar = caller?.avatar || '';
      
      const targetIds = data.callees.filter(id => id !== userId);
      
      if (targetIds.length > 0) {
        const callTypeTitle = data.callType === 'video' ? 'Video' : 'Voice';
        const payload = {
          type: 'call',
          title: `Incoming ${callTypeTitle} Call`,
          body: `${callerName} is calling you`,
          callId: data.callId || data.conversationId, // Frontend handles room ID
          callerName,
          callerId: userId,
          callerAvatar,
          conversationId: data.conversationId,
        };

        // 1. Emit via Socket.io instantly for online users
        const messagingGateway = this.moduleRef.get(MessagingGateway, { strict: false });
        if (messagingGateway?.server) {
          targetIds.forEach(id => {
            messagingGateway.server.to(`user_${id}`).emit('incoming-call', payload);
          });
        }

        // 2. Dispatch FCM as reliable fallback for background/offline users
        await notificationsService.sendToUsers(targetIds, payload, userId);
      }
      return { success: true };
    } catch (error) {
      console.error('[Calling] Failed to notify incoming call:', error);
      return { success: false, error: String(error) };
    }
  }

  async joinCall(callId: string, userId: string): Promise<string> {
    const participantId = Types.ObjectId.isValid(userId)
      ? new Types.ObjectId(userId)
      : null;
    if (participantId) {
      await this.callModel.findByIdAndUpdate(callId, {
        $addToSet: { participants: participantId },
      });
    }
    return this.createToken(callId, userId);
  }

  async endCall(callId: string) {
    return this.callModel.findByIdAndUpdate(callId, {
      status: CallStatus.ENDED,
      endedAt: new Date(),
    });
  }

  // ─── LiveKit: Create or reuse a room ──────────────────────────────────────
  async createOrGetRoom(
    dto: CreateLiveKitRoomDto,
    userId: string,
    userName?: string,
  ): Promise<{
    roomName: string;
    token: string;
    joinUrl: string;
    status: CallStatus;
    createdBy?: any;
  }> {
    try {
      let roomName: string;

      if (dto.type === LiveKitRoomType.DM && dto.participantIds?.length === 1) {
        // Sort IDs so both participants always generate the same room name
        const ids = [userId, dto.participantIds[0]].sort();
        roomName = `dm:${ids[0]}:${ids[1]}`;
      } else if (dto.type === LiveKitRoomType.GROUP && dto.conversationId) {
        roomName = `grp:${dto.conversationId}`;
      } else {
        // Meet: generate a unique room name or use provided conversationId
        const uid = dto.conversationId || new Types.ObjectId().toString();
        roomName = `meet:${uid}`;
      }

      // Safe participants conversion
      const safeObjectId = (id: string) => {
        try {
          return Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;
        } catch {
          return null;
        }
      };

      const callerId = safeObjectId(userId);
      const participantsToAdd = (dto.participantIds || [])
        .map((id) => safeObjectId(id))
        .filter((id) => id !== null);

      if (!callerId) {
        throw new BadRequestException('Invalid caller ID');
      }

      const setOnInsert: any = {
        roomName,
        type: dto.type as unknown as CallType,
        createdBy: callerId,
        startedAt: new Date(),
      };

      const set: any = {};

      if (dto.isStarted) {
        set.status = CallStatus.ACTIVE;
      } else {
        setOnInsert.status = CallStatus.PENDING;
      }

      // If conversationId is provided and valid, set it
      if (dto.conversationId && Types.ObjectId.isValid(dto.conversationId)) {
        try {
          setOnInsert.conversationId = new Types.ObjectId(dto.conversationId);
        } catch (e) {
          // Ignore invalid conversationId for meet rooms
        }
      }

      const callUpdate: any = {
        $setOnInsert: setOnInsert,
        $addToSet: {
          participants: { $each: [callerId, ...participantsToAdd] },
        },
      };

      if (Object.keys(set).length > 0) {
        callUpdate.$set = set;
      }

      const call = await this.callModel.findOneAndUpdate(
        { roomName },
        callUpdate,
        { upsert: true, new: true },
      );

      const currentStatus =
        call?.status ||
        (dto.isStarted ? CallStatus.ACTIVE : CallStatus.PENDING);

      if (call) {
        try {
          const notificationsService = this.moduleRef.get(NotificationsService, { strict: false });
          if (notificationsService) {
            const targetIds = (dto.participantIds || []).filter(id => id !== userId);
            
            if (targetIds.length > 0) {
              const callerName = userName || 'Someone';
              
              await notificationsService.sendToUsers(targetIds, {
                type: 'call',
                title: `Incoming Call`,
                body: `${callerName} is calling you`,
                callId: roomName,
                callerName,
                callerId: userId,
                conversationId: dto.conversationId || '',
              }, userId);
            }
          }
        } catch (e) {
          console.error('[LiveKit] Failed to send FCM room notification:', e);
        }
      }

      // Ensure LiveKit room exists (idempotent)
      if (this.roomService) {
        try {
          await this.roomService.createRoom({
            name: roomName,
            emptyTimeout: 60 * 10,
          });
        } catch (err: any) {
          // Room may already exist — that's fine
          if (!err.message?.includes('already exists')) {
            console.warn('[LiveKit] Room creation warning:', err.message);
          }
        }
      }

      const token = await this.createToken(roomName, userId, userName);
      const baseUrl =
        this.configService.get<string>('FRONTEND_URL') ||
        'http://localhost:3000';
      const joinUrl = `${baseUrl}/dashboard/meet/${encodeURIComponent(roomName)}`;

      return {
        roomName,
        token,
        joinUrl,
        status: currentStatus,
        createdBy: call?.createdBy || call?.startedBy,
      };
    } catch (error: any) {
      console.error('[LiveKit] createOrGetRoom error:', error);
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        error.message || 'Failed to initialize meeting room',
      );
    }
  }

  // ─── LiveKit: Generate token for existing room ─────────────────────────────
  async getToken(
    roomName: string,
    userId: string,
    userName?: string,
  ): Promise<{
    roomName: string;
    token: string;
    joinUrl: string;
    status: CallStatus;
    createdBy?: any;
  }> {
    const call = await this.getCallByRoom(roomName);
    const status =
      call?.status ||
      (roomName.startsWith('meet:') ? CallStatus.PENDING : CallStatus.ACTIVE);

    // If meeting not started, only allow creator to join (to start it)
    if (status === CallStatus.PENDING && roomName.startsWith('meet:')) {
      const isCreator = call && call.createdBy?.toString() === userId;
      if (!isCreator) {
        return { roomName, token: '', joinUrl: '', status: 'waiting' as any };
      }

      // Auto-start the meeting if the creator is joining
      await this.callModel.updateOne(
        { roomName },
        { $set: { status: CallStatus.ACTIVE } },
      );
    }

    const token = await this.createToken(roomName, userId, userName);
    const baseUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3000';
    const joinUrl = `${baseUrl}/dashboard/meet/${encodeURIComponent(roomName)}`;
    return {
      roomName,
      token,
      joinUrl,
      status,
      createdBy: call?.createdBy || call?.startedBy,
    };
  }

  async endRoomByRoomName(
    roomName: string,
    userId: string,
    roles: string[] = [],
  ) {
    const call = await this.getCallByRoom(roomName);
    if (!call) throw new NotFoundException('Meeting not found');

    // 245: Only creator or admins can end the meeting for all
    const isOwner =
      call.createdBy?.toString() === userId ||
      call.startedBy?.toString() === userId;

    const isAuthorized =
      isOwner || roles.includes('SUPER_ADMIN') || roles.includes('ADMIN');

    if (!isAuthorized) {
      throw new BadRequestException(
        'Only the host can end the meeting for all participants',
      );
    }

    await this.callModel.updateOne(
      { roomName },
      {
        $set: {
          status: CallStatus.ENDED,
          endedAt: new Date(),
        },
      },
    );

    // Notify all participants via socket before/after deleting the room
    const participantIds = call.participants?.map((p) => p.toString()) || [];
    const host = await this.usersService.findById(userId);
    const hostName = host
      ? `${host.firstName} ${host.lastName || ''}`.trim()
      : 'The host';

    // Forcibly close the room in LiveKit to kick all users
    if (this.roomService) {
      try {
        await this.roomService.deleteRoom(roomName);
      } catch (err: any) {
        console.warn('[LiveKit] Delete room error:', err.message);
      }
    }

    // Broadcast specifically why they were kicked
    const messagingGateway = this.moduleRef.get(MessagingGateway, {
      strict: false,
    });
    if (messagingGateway?.server) {
      participantIds.forEach((pid) => {
        // Emit to everyone except the person who clicked it (they already see their own toast from frontend)
        if (pid !== userId) {
          messagingGateway.server.to(`user_${pid}`).emit('call:ended', {
            roomName,
            message: `${hostName} has ended the meeting for all participants.`,
          });
        }
      });
    }

    return { success: true };
  }

  // ─── Core token creation ──────────────────────────────────────────────────
  async createToken(
    roomName: string,
    participantIdentity: string,
    participantName?: string,
  ): Promise<string> {
    if (!this.apiKey || !this.apiSecret) {
      throw new BadRequestException(
        'LiveKit is not configured on the server. Please set LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and LIVEKIT_URL in your .env file.',
      );
    }

    let finalName = participantName;
    let avatarUrl = '';
    if (!finalName || finalName === participantIdentity) {
      try {
        const dbUser = await this.usersService.findById(participantIdentity);
        if (dbUser) {
          finalName = `${dbUser.firstName} ${dbUser.lastName || ''}`.trim();
          avatarUrl = dbUser.avatar || '';
        }
      } catch (error) {
        // Ignore if not found
      }
    }

    const at = new AccessToken(this.apiKey, this.apiSecret, {
      identity: participantIdentity,
      name: finalName || participantIdentity,
      metadata: JSON.stringify({ avatar: avatarUrl }),
      ttl: 60 * 60 * 4, // 4 hours
    });
    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    return at.toJwt();
  }

  // ─── Get call log by room name ─────────────────────────────────────────────
  async getCallByRoom(roomName: string) {
    return this.callModel.findOne({ roomName }).exec();
  }
}
