import { Module } from '@nestjs/common';
import { CommunicationService } from './communication.service.js';
import { CommunicationGateway } from './communication.gateway.js';
import { AiModule } from '../ai/ai.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../../database/schemas/user.schema.js';
import { CommunicationController } from './communication.controller.js';
import { VoiceModule } from '../voice/voice.module.js';

@Module({
  imports: [
    AiModule,
    UsersModule,
    AuthModule,
    VoiceModule,
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  controllers: [CommunicationController],
  providers: [CommunicationGateway, CommunicationService],
  exports: [CommunicationService],
})
export class CommunicationModule {}
