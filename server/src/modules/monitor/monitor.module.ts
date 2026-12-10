import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MonitorController } from './monitor.controller.js';
import { MonitorService } from './monitor.service.js';

// Schemas
import { SupportTicket, SupportTicketSchema } from '../support-tickets/schemas/support-ticket.schema.js';
import { Report, ReportSchema } from '../../database/schemas/report.schema.js';
import { User, UserSchema } from '../../database/schemas/user.schema.js';
import { Gig, GigSchema } from '../../database/schemas/gig.schema.js';
import { Course, CourseSchema } from '../../database/schemas/course.schema.js';
import { FreelanceDispute, FreelanceDisputeSchema } from '../../database/schemas/freelance-dispute.schema.js';
import { FreelanceOrder, FreelanceOrderSchema } from '../../database/schemas/freelance-order.schema.js';
import { JobReport, JobReportSchema } from '../../database/schemas/job-report.schema.js';
import { SellerProfile, SellerProfileSchema } from '../../database/schemas/seller-profile.schema.js';
import { Post, PostSchema } from '../../database/schemas/post.schema.js';

// Modules
import { NotificationModule } from '../notification/notification.module.js';
import { MailModule } from '../../infrastructure/mail/mail.module.js';
import { SocketModule } from '../socket/socket.module.js';
import { RedisModule } from '../../infrastructure/redis/redis.module.js';
import { ActivityModule } from '../activity/activity.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SupportTicket.name, schema: SupportTicketSchema },
      { name: Report.name, schema: ReportSchema },
      { name: User.name, schema: UserSchema },
      { name: Gig.name, schema: GigSchema },
      { name: Course.name, schema: CourseSchema },
      { name: FreelanceDispute.name, schema: FreelanceDisputeSchema },
      { name: FreelanceOrder.name, schema: FreelanceOrderSchema },
      { name: JobReport.name, schema: JobReportSchema },
      { name: SellerProfile.name, schema: SellerProfileSchema },
      { name: Post.name, schema: PostSchema },
    ]),
    NotificationModule,
    MailModule,
    SocketModule,
    RedisModule,
    ActivityModule,
  ],
  controllers: [MonitorController],
  providers: [MonitorService],
  exports: [MonitorService],
})
export class MonitorModule { }
