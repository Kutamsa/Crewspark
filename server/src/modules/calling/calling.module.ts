import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CallingService } from './calling.service.js';
import {
  CallingController,
  LegacyCallingController,
} from './calling.controller.js';
import { Call, CallSchema } from './schemas/call.schema.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ConversationsModule } from '../conversations/conversations.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Call.name, schema: CallSchema }]),
    UsersModule,
    forwardRef(() => NotificationsModule),
    forwardRef(() => ConversationsModule),
  ],
  controllers: [CallingController, LegacyCallingController],
  providers: [CallingService],
  exports: [CallingService],
})
export class CallingModule {}
