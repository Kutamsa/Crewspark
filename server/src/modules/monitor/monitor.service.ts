import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { SupportTicketDocument } from '../support-tickets/schemas/support-ticket.schema.js';
import { ReportDocument } from '../../database/schemas/report.schema.js';
import { UserDocument } from '../../database/schemas/user.schema.js';
import { GigDocument } from '../../database/schemas/gig.schema.js';
import { CourseDocument } from '../../database/schemas/course.schema.js';
import { PostDocument } from '../../database/schemas/post.schema.js';
import { FreelanceDisputeDocument, DisputeStatus } from '../../database/schemas/freelance-dispute.schema.js';
import { MessagingGateway } from '../socket/messaging.gateway.js';
import { FreelanceOrderDocument } from '../../database/schemas/freelance-order.schema.js';
import { JobReportDocument } from '../../database/schemas/job-report.schema.js';
import { SellerProfileDocument } from '../../database/schemas/seller-profile.schema.js';
import { NotificationService } from '../notification/notification.service.js';
import { RedisService } from '../../infrastructure/redis/redis.service.js';
import { NotificationType } from '../../database/schemas/notification.schema.js';
import { EmailService } from '../../infrastructure/mail/email.service.js';
import { ActivityService } from '../activity/activity.service.js';

import { TicketFiltersDto } from './dto/ticket-filters.dto.js';
import { ReportFiltersDto, ReportModerationAction } from './dto/report-action.dto.js';
import { VerificationFiltersDto, VerificationStatus, VerificationType } from './dto/verification-action.dto.js';
import { GigReportFiltersDto, CourseReportFiltersDto } from './dto/monitor-overview.dto.js';

// Month name helper
const MONTH_NAMES = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Injectable()
export class MonitorService {
  constructor(
    @InjectModel('SupportTicket') private ticketModel: Model<SupportTicketDocument>,
    @InjectModel('Report') private reportModel: Model<ReportDocument>,
    @InjectModel('User') private userModel: Model<UserDocument>,
    @InjectModel('Gig') private gigModel: Model<GigDocument>,
    @InjectModel('Course') private courseModel: Model<CourseDocument>,
    @InjectModel('FreelanceDispute') private disputeModel: Model<FreelanceDisputeDocument>,
    @InjectModel('FreelanceOrder') private orderModel: Model<FreelanceOrderDocument>,
    @InjectModel('JobReport') private jobReportModel: Model<JobReportDocument>,
    @InjectModel('SellerProfile') private sellerModel: Model<SellerProfileDocument>,
    @InjectModel('Post') private postModel: Model<PostDocument>,
    private readonly notificationService: NotificationService,
    private readonly emailService: EmailService,
    private readonly messagingGateway: MessagingGateway,
    private readonly redisService: RedisService,
    private readonly activityService: ActivityService,
  ) { }

  // ━━━━━━━━━━━━━━━━━━━━
  // OVERVIEW STATS
  // ━━━━━━━━━━━━━━━━━━━━
  async getOverviewStats() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

    const [
      openDisputes,
      resolvedMonth,
      disputedOrders,
      disputedOrdersLastMonth,
      tickets,
      disputesThisMonth,
      disputesLastMonth,
      resolvedWithDates,
      resolvedTicketsThisMonth,
      resolvedTicketsLastMonth,
    ] = await Promise.all([
      this.disputeModel.countDocuments({ status: { $in: [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW] } }),
      this.disputeModel.countDocuments({
        status: { $in: [DisputeStatus.RESOLVED_REFUND, DisputeStatus.RESOLVED_RELEASE, DisputeStatus.RESOLVED_PARTIAL, DisputeStatus.CLOSED] },
        resolvedAt: { $gte: startOfMonth },
      }),
      this.orderModel.find({ status: 'disputed' }).select('totalAmount').lean(),
      this.orderModel.find({ status: 'disputed', createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo } }).select('totalAmount').lean(),
      this.ticketModel.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      this.disputeModel.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
      this.disputeModel.countDocuments({ createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo } }),
      this.disputeModel.find({
        status: { $in: [DisputeStatus.RESOLVED_REFUND, DisputeStatus.RESOLVED_RELEASE, DisputeStatus.RESOLVED_PARTIAL] },
        resolvedAt: { $exists: true },
        createdAt: { $gte: thirtyDaysAgo },
      }).select('createdAt resolvedAt').lean(),
      this.ticketModel.countDocuments({ status: 'resolved', updatedAt: { $gte: thirtyDaysAgo } }),
      this.ticketModel.countDocuments({ status: 'resolved', updatedAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo } }),
    ]);

    const valueAtRisk = disputedOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const valueAtRiskLastMonth = disputedOrdersLastMonth.reduce((sum, o: any) => sum + (o.totalAmount || 0), 0);
    const valueAtRiskTrendRaw = (valueAtRiskLastMonth > 0 && valueAtRisk > 0)
      ? Math.round(((valueAtRisk - valueAtRiskLastMonth) / valueAtRiskLastMonth) * 100)
      : null;
    const valueAtRiskTrend = valueAtRiskTrendRaw !== null ? `${valueAtRiskTrendRaw >= 0 ? '+' : ''}${valueAtRiskTrendRaw}%` : null;

    // Real average resolution days
    const avgResolutionDays = resolvedWithDates.length > 0
      ? Math.round(
        resolvedWithDates.reduce((sum, d: any) => {
          return sum + (new Date(d.resolvedAt).getTime() - new Date(d.createdAt).getTime());
        }, 0) / resolvedWithDates.length / (1000 * 60 * 60 * 24) * 10,
      ) / 10
      : null;

    // Real trend strings
    const disputeTrendRaw = (disputesLastMonth > 0 && disputesThisMonth > 0)
      ? Math.round(((disputesThisMonth - disputesLastMonth) / disputesLastMonth) * 100)
      : null;
    const disputesTrend = disputeTrendRaw !== null ? `${disputeTrendRaw >= 0 ? '+' : ''}${disputeTrendRaw}%` : null;

    const ticketTrendRaw = (resolvedTicketsLastMonth > 0 && resolvedTicketsThisMonth > 0)
      ? Math.round(((resolvedTicketsThisMonth - resolvedTicketsLastMonth) / resolvedTicketsLastMonth) * 100)
      : null;
    const ticketResolutionTrend = ticketTrendRaw !== null ? `${ticketTrendRaw >= 0 ? '+' : ''}${ticketTrendRaw}%` : null;

    return {
      openDisputes,
      valueAtRisk,
      avgResolutionDays,
      resolvedMonth,
      disputesTrend,
      ticketResolutionTrend,
      valueAtRiskTrend,
      resolvedTrend: ticketResolutionTrend,
      ticketsSummary: tickets,
    };
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // ANALYTICS TIMESERIES
  // ━━━━━━━━━━━━━━━━━━━━
  async getAnalyticsTimeseries(months = 6) {
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);

    const monthProject = {
      $concat: [
        { $arrayElemAt: [MONTH_NAMES, '$_id.month'] },
        ' ',
        { $toString: '$_id.year' },
      ],
    };
    const groupStage = {
      _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
    };

    const [ticketsByMonth, disputesByMonth, reportsByMonth, resolvedDisputes, totalDisputes] = await Promise.all([
      this.ticketModel.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { ...groupStage, tickets: { $sum: 1 } } },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
        { $project: { _id: 0, month: monthProject, tickets: 1 } },
      ]),
      this.disputeModel.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { ...groupStage, disputes: { $sum: 1 } } },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
        { $project: { _id: 0, month: monthProject, disputes: 1 } },
      ]),
      this.reportModel.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { ...groupStage, reports: { $sum: 1 } } },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
        { $project: { _id: 0, month: monthProject, reports: 1 } },
      ]),
      this.disputeModel.countDocuments({ status: { $in: [DisputeStatus.RESOLVED_REFUND, DisputeStatus.RESOLVED_RELEASE, DisputeStatus.RESOLVED_PARTIAL] } }),
      this.disputeModel.countDocuments({}),
    ]);

    // Dispute Resolution Rate: compute as long as there is at least 1 dispute
    const disputeResolutionRate = totalDisputes > 0
      ? Math.round((resolvedDisputes / totalDisputes) * 100)
      : null;

    // SLA: disputes resolved within 72 hours
    const [withinSla, outsideSla] = await Promise.all([
      this.disputeModel.countDocuments({
        resolvedAt: { $exists: true },
        $expr: { $lte: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 259200000] },
      }),
      this.disputeModel.countDocuments({
        resolvedAt: { $exists: true },
        $expr: { $gt: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 259200000] },
      }),
    ]);
    const totalSla = withinSla + outsideSla;

    // Compute SLA metrics when there is at least 1 resolved dispute
    const slaPercent = totalSla > 0 ? Math.round((withinSla / totalSla) * 100) : null;
    const slaData = totalSla > 0
      ? [
        { name: 'Within SLA', value: slaPercent, color: '#3b82f6' },
        { name: 'Overdue', value: 100 - (slaPercent as number), color: '#e2e8f0' },
      ]
      : [];  // Empty array → frontend ChartEmpty guard triggers

    // Activity heatmap: count events per (dayOfWeek, hour) for last 7 days
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const heatmapGroup = {
      $group: {
        _id: {
          day: { $dayOfWeek: '$createdAt' }, // 1=Sun … 7=Sat
          hour: { $hour: '$createdAt' },
        },
        count: { $sum: 1 },
      },
    };
    const heatmapMatch = { $match: { createdAt: { $gte: sevenDaysAgo } } };

    const [ticketHeat, disputeHeat, reportHeat] = await Promise.all([
      this.ticketModel.aggregate([heatmapMatch, heatmapGroup]),
      this.disputeModel.aggregate([heatmapMatch, heatmapGroup]),
      this.reportModel.aggregate([heatmapMatch, heatmapGroup]),
    ]);

    // Merge all collections into a single 7×24 grid (day 0=Mon … 6=Sun, ISO convention)
    const heatmapGrid: Record<string, number> = {};
    const isoDay = (mongoDay: number) => ((mongoDay + 5) % 7); // MongoDB: 1=Sun → ISO: 0=Mon
    for (const r of [...ticketHeat, ...disputeHeat, ...reportHeat]) {
      const key = `${isoDay(r._id.day)}_${r._id.hour}`;
      heatmapGrid[key] = (heatmapGrid[key] || 0) + r.count;
    }
    // Shape into array for the frontend
    const activityHeatmap = Object.entries(heatmapGrid).map(([key, value]) => {
      const [day, hour] = key.split('_').map(Number);
      return { day, hour, value };
    });

    return {
      ticketsByMonth,
      disputesByMonth,
      reportsByMonth,
      slaData,
      slaPercent,           // null when no resolved disputes
      disputeResolutionRate, // null when no disputes
      totalDisputes,         // expose denominator for frontend guard
      totalSla,              // expose denominator for frontend guard
      activityHeatmap,       // real 7-day activity data
    };
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // DASHBOARD QUEUE
  // ━━━━━━━━━━━━━━━━━━━━
  async getDashboardQueue() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [urgentTickets, openDisputes, openReports, pendingVerifications, recentActivity] = await Promise.all([
      this.ticketModel.find({ status: { $in: ['open', 'pending'] }, createdAt: { $gte: thirtyDaysAgo } })
        .populate('userId', 'firstName lastName')
        .sort({ createdAt: 1 })
        .limit(20)
        .lean(),
      this.disputeModel.find({ status: { $in: [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW] }, createdAt: { $gte: thirtyDaysAgo } })
        .populate('raisedBy', 'firstName lastName')
        .sort({ createdAt: 1 })
        .limit(20)
        .lean(),
      this.reportModel.find({ status: { $ne: 'resolved' }, createdAt: { $gte: thirtyDaysAgo } })
        .sort({ createdAt: 1 })
        .limit(20)
        .lean(),
      this.userModel.find({
        createdAt: { $gte: thirtyDaysAgo },
        $or: [
          { 'employerData.employerVerificationStatus': 'PENDING' },
          {
            isVerified: false,
            roles: { $in: ['FREELANCER', 'SERVICE_PROVIDER', 'GIG_CREATOR', 'TEACHER', 'TUTOR', 'INSTRUCTOR', 'RECRUITER', 'EMPLOYER', 'COMPANY'] },
            'verificationTimeline.action': { $not: { $regex: /^Verification Rejected/ } }
          }
        ]
      })
        .sort({ createdAt: 1 })
        .limit(20)
        .lean(),
      this.disputeModel.find({ resolvedAt: { $exists: true } })
        .sort({ resolvedAt: -1 })
        .limit(10)
        .populate('raisedBy', 'firstName lastName')
        .lean(),
    ]);

    const queueItems = [
      ...urgentTickets.map((t: any) => {
        const priority = t.priority ? t.priority.toUpperCase() : 'MEDIUM';
        return {
          id: t._id.toString(),
          referenceId: `TKT-${t._id.toString().slice(-4).toUpperCase()}`,
          title: t.category || 'Support Ticket',
          category: 'Support',
          priority: priority,
          createdAt: t.createdAt,
          deadlineAt: new Date(new Date(t.createdAt).getTime() + 48 * 3600000),
          slaTarget: 48,
        };
      }),
      ...openDisputes.map((d: any) => ({
        id: d._id.toString(),
        referenceId: `DSP-${d._id.toString().slice(-4).toUpperCase()}`,
        title: d.reason?.replace(/_/g, ' ')?.replace(/\b\w/g, (c: string) => c.toUpperCase()) || 'Dispute',
        category: 'Dispute',
        priority: 'URGENT',
        createdAt: d.createdAt,
        deadlineAt: new Date(new Date(d.createdAt).getTime() + 72 * 3600000),
        slaTarget: 72,
      })),
      ...openReports.map((r: any) => ({
        id: r._id.toString(),
        referenceId: `RPT-${r._id.toString().slice(-4).toUpperCase()}`,
        title: `${r.reason ? r.reason.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : 'Content Report'}`,
        category: 'Moderation',
        priority: 'HIGH',
        createdAt: r.createdAt,
        deadlineAt: new Date(new Date(r.createdAt).getTime() + 24 * 3600000),
        slaTarget: 24,
      })),
      ...pendingVerifications.map((v: any) => {
        const submittedAt = v.verificationDocuments?.[v.verificationDocuments?.length - 1]?.uploadedAt || v.createdAt;
        return {
          id: v._id.toString(),
          referenceId: `VER-${v._id.toString().slice(-4).toUpperCase()}`,
          title: `Verification review required`,
          category: 'Verification',
          priority: 'HIGH',
          createdAt: submittedAt,
          deadlineAt: new Date(new Date(submittedAt).getTime() + 48 * 3600000),
          slaTarget: 48,
        };
      }),
    ].sort((a, b) => new Date(a.deadlineAt).getTime() - new Date(b.deadlineAt).getTime()).slice(0, 30);

    const timeline = recentActivity.map((d: any) => ({
      title: `Dispute resolved — ${d.resolution || 'Case closed'}`,
      desc: `Case #${d._id.toString().slice(-6).toUpperCase()}`,
      at: d.resolvedAt,
    }));

    return { queueItems, alerts: [], timeline };
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // SUPPORT TICKETS
  // ━━━━━━━━━━━━━━━━━━━━
  async getTickets(filters: TicketFiltersDto) {
    const { page = 1, limit = 20, status, priority, assignee, search, sort = 'createdAt', order = 'desc' } = filters;
    const query: any = {};

    if (status) query.status = status;
    if (priority) query.priority = priority;
    if (assignee) query.assignedTo = new Types.ObjectId(assignee);
    if (search) {
      query.$or = [
        { message: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
      ];
    }

    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.ticketModel.find(query)
        .populate('userId', 'firstName lastName email avatar')
        .populate('assignedTo', 'firstName lastName')
        .sort({ [sort]: order === 'desc' ? -1 : 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.ticketModel.countDocuments(query),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getTicketById(id: string) {
    const ticket = await this.ticketModel.findById(id)
      .populate('userId', 'firstName lastName email avatar')
      .populate('assignedTo', 'firstName lastName')
      .lean();
    if (!ticket) throw new NotFoundException('Ticket not found');
    return ticket;
  }

  async updateTicketStatus(id: string, status: string, adminId: string, note?: string) {
    const ticket = await this.ticketModel.findById(id);
    if (!ticket) throw new NotFoundException('Ticket not found');
    ticket.status = status;
    ticket.history.push({
      status,
      note: note || `Status changed to ${status}`,
      changedBy: new Types.ObjectId(adminId),
      at: new Date(),
    });
    ticket.markModified('history');
    await ticket.save();

    if (this.messagingGateway && this.messagingGateway.server) {
      this.messagingGateway.server.to(`support_${id}`).emit('support:status', { ticketId: id, status });
      this.messagingGateway.server.emit('monitor:refresh');
    }

    await this.notificationService.create({
      recipientId: ticket.userId.toString(),
      title: 'Support Ticket Updated',
      message: `Your ticket has been marked as ${status}.`,
      type: NotificationType.INFO,
    });
    return ticket;
  }

  async replyToTicket(id: string, message: string, adminId: string) {
    const ticket = await this.ticketModel.findById(id);
    if (!ticket) throw new NotFoundException('Ticket not found');
    const newHistoryEntry = { status: ticket.status, note: `Reply: ${message}`, changedBy: new Types.ObjectId(adminId), at: new Date() };
    ticket.history.push(newHistoryEntry);
    ticket.markModified('history');
    await ticket.save();

    // Broadcast the reply
    const room = `support_${id}`;
    const payload = {
      ticketId: id,
      message: {
        id: `reply-${ticket.history.length - 1}`,
        sender: 'Support',
        name: 'Support Team',
        time: newHistoryEntry.at.toLocaleString(),
        text: message
      }
    };

    if (this.messagingGateway && this.messagingGateway.server) {
      this.messagingGateway.server.to(room).emit('support:message', payload);
      this.messagingGateway.server.emit('monitor:refresh');
    }

    await this.notificationService.create({
      recipientId: ticket.userId.toString(),
      title: 'New Reply on Support Ticket',
      message: `Support team replied: ${message.substring(0, 80)}...`,
      type: NotificationType.INFO,
    });
    return ticket;
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // CONTENT MODERATION (REPORTS)
  // ━━━━━━━━━━━━━━━━━━━━
  async getReports(filters: ReportFiltersDto) {
    const { page = 1, limit = 100, status, category, search, sort = 'createdAt', order = 'desc' } = filters;
    const matchQuery: any = {};

    if (status) matchQuery.status = status;
    if (category) matchQuery.reportedEntityType = category;
    if (search) matchQuery.reason = { $regex: search, $options: 'i' };

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.reportModel.aggregate([
        { $match: matchQuery },
        {
          $lookup: {
            from: 'users',
            localField: 'reporterId',
            foreignField: '_id',
            as: 'reporterArr',
            pipeline: [{ $project: { firstName: 1, lastName: 1, email: 1, avatar: 1 } }],
          },
        },
        { $addFields: { reporterId: { $arrayElemAt: ['$reporterArr', 0] } } },
        {
          $lookup: {
            from: 'reports',
            localField: 'reportedEntityId',
            foreignField: 'reportedEntityId',
            as: 'siblingReports',
          },
        },
        {
          $addFields: {
            computedFlagCount: { $size: '$siblingReports' },
          },
        },
        {
          $lookup: {
            from: 'posts',
            localField: 'reportedEntityId',
            foreignField: '_id',
            as: 'postArr',
            pipeline: [{ $project: { likeCount: 1, commentCount: 1, shareCount: 1, authorId: 1, media: 1, caption: 1 } }]
          },
        },
        { $addFields: { postData: { $arrayElemAt: ['$postArr', 0] } } },
        {
          $lookup: {
            from: 'users',
            localField: 'postData.authorId',
            foreignField: '_id',
            as: 'authorArr',
            pipeline: [{ $project: { firstName: 1, lastName: 1, avatar: 1, username: 1 } }]
          }
        },
        { $addFields: { authorData: { $arrayElemAt: ['$authorArr', 0] } } },
        { $project: { siblingReports: 0, reporterArr: 0, postArr: 0, authorArr: 0 } },
        { $sort: { [sort]: order === 'desc' ? -1 : 1 } },
        { $skip: skip },
        { $limit: limit },
      ]),
      this.reportModel.countDocuments(matchQuery),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async handleReportAction(id: string, action: ReportModerationAction, adminId: string, reason?: string) {
    const report = await this.reportModel.findById(id);
    if (!report) throw new NotFoundException('Report not found');

    if (action === ReportModerationAction.DISMISS) {
      report.status = 'dismissed';
      await report.save();
      return { success: true, message: `Report dismissed` };
    } else if (action === ReportModerationAction.ESCALATE) {
      report.status = 'escalated';
      await report.save();
      return { success: true, message: `Report escalated` };
    }

    report.status = 'resolved';
    await report.save();

    if (this.messagingGateway && this.messagingGateway.server) {
      this.messagingGateway.server.emit('monitor:refresh');
    }

    if (action === ReportModerationAction.REMOVE_CONTENT) {
      // Content removal based on entity type handled by respective module
      if (report.reportedEntityType === 'post') {
        const updatedPost = await this.postModel.findByIdAndUpdate(report.reportedEntityId, { isHidden: true }, { new: true });

        // Invalidate feed cache globally to ensure it disappears instantly
        try {
          await this.redisService.invalidateTag('social_feed');
          if (updatedPost && updatedPost.authorId) {
            await this.redisService.invalidateTag(`feed:user:${updatedPost.authorId}`);

            const safeAuthorId = (updatedPost.authorId as any)?._id?.toString() || updatedPost.authorId?.toString();
            // Notify the author that their content was removed
            await this.activityService.create({
              userId: safeAuthorId,
              actorId: (adminId as any)?._id?.toString() || adminId?.toString() || safeAuthorId,
              type: 'system_alert',
              entityType: 'post',
              entityId: updatedPost._id.toString(),
              content: `Your post was removed for violating community guidelines. Reason: ${report.reason || 'Violation of terms'}`,
              isRead: false
            });
          }
        } catch (e) {
          // ignore cache errors
        }

        // Broadcast the removal via WebSocket to hide it in real-time
        if (this.messagingGateway && this.messagingGateway.server) {
          this.messagingGateway.server.emit('post:removed', { postId: report.reportedEntityId });
        }
      }
    } else if (action === ReportModerationAction.WARN_USER) {
      let targetUserId: string | null = null;
      let targetContentInfo = 'content';
      if (report.reportedEntityType === 'post') {
        const post = await this.postModel.findById(report.reportedEntityId);
        if (post && post.authorId) {
          targetUserId = (post.authorId as any)?._id?.toString() || post.authorId.toString();
          targetContentInfo = 'post';
        }
      } else if (report.reportedEntityType === 'user') {
        targetUserId = (report.reportedEntityId as any)?._id?.toString() || report.reportedEntityId.toString();
        targetContentInfo = 'profile';
      }

      if (targetUserId) {
        // Create activity to instantly push to the UI notification tray
        await this.activityService.create({
          userId: targetUserId,
          actorId: (adminId as any)?._id?.toString() || adminId?.toString() || targetUserId,
          type: 'system_alert',
          entityType: report.reportedEntityType,
          entityId: (report.reportedEntityId as any)?._id?.toString() || report.reportedEntityId.toString(),
          content: `Warning: Your ${targetContentInfo} was flagged for violating community guidelines. Reason: ${report.reason || 'Violation of terms'}`,
          isRead: false
        });

        // Also create standard notification for redundancy
        await this.notificationService.create({
          recipientId: targetUserId,
          title: 'Content Warning',
          message: `Your ${targetContentInfo} has been flagged. Reason: ${report.reason || 'Violation of terms'}`,
          type: NotificationType.WARNING,
        });
      }
    } else if (action === ReportModerationAction.BAN_USER) {
      if (report.reportedEntityType === 'user') {
        await this.userModel.findByIdAndUpdate(report.reportedEntityId, { isActive: false });
      }
    }

    return { success: true, message: `Action ${action} applied to report ${id}` };
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // VERIFICATION CENTER
  // ━━━━━━━━━━━━━━━━━━━━
  async getVerifications(filters: VerificationFiltersDto) {
    const { page = 1, limit = 20, type, status, sort = 'createdAt', order = 'desc' } = filters;
    const query: any = {};

    const targetStatus = status ? status.toUpperCase() : 'PENDING';

    if (type === VerificationType.TEACHER) {
      query.roles = { $in: ['TEACHER', 'TUTOR', 'INSTRUCTOR'] };
    } else if (type === VerificationType.RECRUITER) {
      query.roles = { $in: ['RECRUITER', 'EMPLOYER', 'COMPANY'] };
    } else if (type === VerificationType.FREELANCER) {
      query.roles = { $in: ['FREELANCER', 'SERVICE_PROVIDER', 'GIG_CREATOR'] };
    }

    if (status === VerificationStatus.PENDING) {
      // Filter by pending depending on role
      if (type === VerificationType.RECRUITER) {
        query['employerData.employerVerificationStatus'] = 'PENDING';
      } else {
        query.isVerified = false;
        // Exclude users who have been rejected to maintain pending queue integrity
        query['verificationTimeline.action'] = { $not: { $regex: /^Verification Rejected/ } };
      }
    } else if (status === VerificationStatus.APPROVED) {
      if (type === VerificationType.RECRUITER) {
        query['employerData.employerVerificationStatus'] = 'VERIFIED';
      } else {
        query.isVerified = true;
      }
    } else if (status === VerificationStatus.REJECTED) {
      if (type === VerificationType.RECRUITER) {
        query['employerData.employerVerificationStatus'] = 'REJECTED';
      } else {
        query.isVerified = false; // Note: You'd ideally check verificationTimeline for rejection
      }
    }

    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.userModel.find(query)
        .select('firstName lastName email avatar employerData roles isVerified teacherVerificationStatus freelancerVerificationStatus createdAt verificationDocuments verificationTimeline')
        .sort({ [sort]: order === 'desc' ? -1 : 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.userModel.countDocuments(query),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getVerificationTimeline(userId: string) {
    const user = await this.userModel.findById(userId)
      .select('verificationTimeline')
      .lean() as any;
    if (!user) throw new NotFoundException('User not found');
    return { timeline: user.verificationTimeline || [] };
  }

  async approveVerification(id: string, adminId: string, note?: string, type?: VerificationType) {
    const user = await this.userModel.findById(id);
    if (!user) throw new NotFoundException('User not found');

    const update: any = {};

    // Validate/Determine the verification target without trusting the client blindly
    if (type === VerificationType.RECRUITER || (!type && user.employerData?.employerVerificationStatus === 'PENDING')) {
      if (user.employerData?.employerVerificationStatus !== 'PENDING') {
        throw new BadRequestException('User does not have a pending recruiter verification');
      }
      update['employerData.isVerifiedEmployer'] = true;
      update['employerData.employerVerificationStatus'] = 'VERIFIED';
    } else if (type === VerificationType.TEACHER || (!type && user.teacherVerificationStatus === 'PENDING')) {
      if (user.teacherVerificationStatus !== 'PENDING') {
        throw new BadRequestException('User does not have a pending teacher verification');
      }
      update.teacherVerificationStatus = 'VERIFIED';
    } else if (type === VerificationType.FREELANCER || (!type && user.freelancerVerificationStatus === 'PENDING')) {
      if (user.freelancerVerificationStatus !== 'PENDING') {
        throw new BadRequestException('User does not have a pending freelancer verification');
      }
      update.freelancerVerificationStatus = 'VERIFIED';

      // Update nested seller profile isVerifiedInstructor flag
      await this.sellerModel.updateOne(
        { userId: user._id } as any,
        { $set: { isVerifiedInstructor: true } }
      );
    } else if (type === VerificationType.IDENTITY || (!type && !user.isVerified)) {
      update.isVerified = true;
    } else {
      throw new BadRequestException('Could not determine verification type to approve');
    }

    update.$push = {
      verificationTimeline: {
        action: `Verification Approved - ${type || 'General'}`,
        by: new Types.ObjectId(adminId),
        at: new Date(),
        note: note || '',
      },
    };
    await this.userModel.findByIdAndUpdate(id, update);

    await this.notificationService.create({
      recipientId: id,
      title: 'Verification Approved',
      message: `Congratulations! Your ${type || 'general'} verification request has been approved.`,
      type: NotificationType.SUCCESS,
    });

    if (this.messagingGateway && this.messagingGateway.server) {
      this.messagingGateway.server.emit('monitor:refresh');
    }

    return { success: true };
  }

  async rejectVerification(id: string, reason: string, adminId: string, type?: VerificationType) {
    const user = await this.userModel.findById(id);
    if (!user) throw new NotFoundException('User not found');

    const update: any = {};

    // Validate/Determine the verification target
    if (type === VerificationType.RECRUITER || (!type && user.employerData?.employerVerificationStatus === 'PENDING')) {
      if (user.employerData?.employerVerificationStatus !== 'PENDING') {
        throw new BadRequestException('User does not have a pending recruiter verification');
      }
      update['employerData.isVerifiedEmployer'] = false;
      update['employerData.employerVerificationStatus'] = 'REJECTED';
    } else if (type === VerificationType.TEACHER || (!type && user.teacherVerificationStatus === 'PENDING')) {
      if (user.teacherVerificationStatus !== 'PENDING') {
        throw new BadRequestException('User does not have a pending teacher verification');
      }
      update.teacherVerificationStatus = 'REJECTED';
    } else if (type === VerificationType.FREELANCER || (!type && user.freelancerVerificationStatus === 'PENDING')) {
      if (user.freelancerVerificationStatus !== 'PENDING') {
        throw new BadRequestException('User does not have a pending freelancer verification');
      }
      update.freelancerVerificationStatus = 'REJECTED';

      // Update nested seller profile isVerifiedInstructor flag
      await this.sellerModel.updateOne(
        { userId: user._id } as any,
        { $set: { isVerifiedInstructor: false } }
      );
    } else if (type === VerificationType.IDENTITY || (!type && !user.isVerified)) {
      update.isVerified = false;
    } else {
      throw new BadRequestException('Could not determine verification type to reject');
    }

    update.$push = {
      verificationTimeline: {
        action: `Verification Rejected — ${reason}`,
        by: new Types.ObjectId(adminId),
        at: new Date(),
        note: reason,
      },
    };
    await this.userModel.findByIdAndUpdate(id, update);

    await this.notificationService.create({
      recipientId: id,
      title: 'Verification Rejected',
      message: `Your ${type || 'general'} verification request was rejected. Reason: ${reason}`,
      type: NotificationType.ERROR,
    });

    const userRole = user.roles && user.roles.length > 0 ? user.roles[0] : 'User';
    await this.emailService.sendVerificationRejectedEmail(
      user.email,
      `${user.firstName} ${user.lastName}`,
      userRole,
      reason,
    );

    if (this.messagingGateway && this.messagingGateway.server) {
      this.messagingGateway.server.emit('monitor:refresh');
    }

    return { success: true };
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // REPORTED GIGS (Jobs)
  // ━━━━━━━━━━━━━━━━━━━━
  async getReportedGigs(filters: GigReportFiltersDto) {
    const { page = 1, limit = 20, status, search, sort = 'createdAt', order = 'desc' } = filters;
    const query: any = {};
    if (status) query.status = status;
    if (search) query.reason = { $regex: search, $options: 'i' };

    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.jobReportModel.find(query)
        .populate({ path: 'jobId', select: 'title company location salaryMin salaryMax status description employer' })
        .populate({ path: 'reporterId', select: 'firstName lastName email avatar' })
        .populate({ path: 'reviewedBy', select: 'firstName lastName' })
        .sort({ [sort]: order === 'desc' ? -1 : 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.jobReportModel.countDocuments(query),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async handleGigAction(id: string, action: string, adminId: string) {
    if (action === 'SUSPEND_GIG') {
      await this.gigModel.findByIdAndUpdate(id, { status: 'paused' });
    } else if (action === 'APPROVE') {
      await this.gigModel.findByIdAndUpdate(id, { status: 'active' });
    }
    await this.jobReportModel.findByIdAndUpdate(id, {
      status: action === 'DISMISS' ? 'dismissed' : 'reviewed',
      reviewedBy: new Types.ObjectId(adminId),
    });

    if (this.messagingGateway && this.messagingGateway.server) {
      this.messagingGateway.server.emit('monitor:refresh');
    }

    return { success: true, action };
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // REPORTED COURSES
  // ━━━━━━━━━━━━━━━━━━━━
  async getReportedCourses(filters: CourseReportFiltersDto) {
    const { page = 1, limit = 20, status, search, sort = 'createdAt', order = 'desc' } = filters;
    const matchQuery: any = { reportedEntityType: { $in: ['course', 'gig'] } };
    if (status) matchQuery.status = status;
    if (search) matchQuery.reason = { $regex: search, $options: 'i' };

    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.reportModel.aggregate([
        { $match: matchQuery },
        {
          $lookup: {
            from: 'users',
            localField: 'reporterId',
            foreignField: '_id',
            as: 'reporterArr',
            pipeline: [{ $project: { firstName: 1, lastName: 1, email: 1, avatar: 1 } }],
          },
        },
        { $addFields: { reporterId: { $arrayElemAt: ['$reporterArr', 0] } } },
        {
          $lookup: {
            from: 'courses',
            localField: 'reportedEntityId',
            foreignField: '_id',
            as: 'courseArr',
            pipeline: [{ $project: { title: 1, thumbnail: 1, instructor: 1, status: 1, originalPrice: 1, category: 1 } }],
          },
        },
        { $addFields: { courseData: { $arrayElemAt: ['$courseArr', 0] } } },
        {
          $lookup: {
            from: 'users',
            localField: 'courseData.instructor',
            foreignField: '_id',
            as: 'instructorArr',
            pipeline: [{ $project: { firstName: 1, lastName: 1, email: 1, avatar: 1 } }],
          },
        },
        { $addFields: { 'courseData.instructorData': { $arrayElemAt: ['$instructorArr', 0] } } },
        {
          $lookup: {
            from: 'reports',
            localField: 'reportedEntityId',
            foreignField: 'reportedEntityId',
            as: 'siblingReports',
          },
        },
        { $addFields: { computedFlagCount: { $size: '$siblingReports' } } },
        { $project: { siblingReports: 0, reporterArr: 0, courseArr: 0, instructorArr: 0 } },
        { $sort: { [sort]: order === 'desc' ? -1 : 1 } },
        { $skip: skip },
        { $limit: limit },
      ]),
      this.reportModel.countDocuments(matchQuery),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async handleCourseAction(id: string, action: string, adminId: string) {
    if (action === 'TAKEDOWN') {
      await this.courseModel.findByIdAndUpdate(id, { status: 'REJECTED' });
    } else if (action === 'APPROVE') {
      await this.courseModel.findByIdAndUpdate(id, { status: 'PUBLISHED' });
    }
    await this.reportModel.findByIdAndUpdate(id, { status: 'resolved' });

    if (this.messagingGateway && this.messagingGateway.server) {
      this.messagingGateway.server.emit('monitor:refresh');
    }

    return { success: true, action };
  }
}
