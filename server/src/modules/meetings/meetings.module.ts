import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MeetingsController } from './meetings.controller.js';
import { MeetingsService } from './meetings.service.js';
import { Meeting, MeetingSchema } from './schemas/meeting.schema.js';
import {
  MeetingNotification,
  MeetingNotificationSchema,
} from './schemas/notification.schema.js';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { MailModule } from '../../infrastructure/mail/mail.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SocketModule } from '../socket/socket.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Meeting.name, schema: MeetingSchema },
      { name: MeetingNotification.name, schema: MeetingNotificationSchema },
    ]),
    forwardRef(() => ConversationsModule),
    forwardRef(() => MessagesModule),
    MailModule,
    forwardRef(() => NotificationsModule),
    forwardRef(() => SocketModule),
  ],
  controllers: [MeetingsController],
  providers: [MeetingsService],
  exports: [MeetingsService],
})
export class MeetingsModule {}
