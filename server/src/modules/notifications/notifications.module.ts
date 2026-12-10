import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { NotificationsService } from './notifications.service.js';
import { NotificationsController } from './notifications.controller.js';
import {
  NotificationToken,
  NotificationTokenSchema,
} from './schemas/notification-token.schema.js';
import { User, UserSchema } from '../../database/schemas/user.schema.js';
import { FirebaseModule } from '../../firebase/firebase.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: NotificationToken.name, schema: NotificationTokenSchema },
      { name: User.name, schema: UserSchema },
    ]),
    FirebaseModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
