import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProfileInsightsController } from './profile-insights.controller.js';
import { ProfileInsightsService } from './profile-insights.service.js';
import { User, UserSchema } from '../../database/schemas/user.schema.js';
import { Resume, ResumeSchema } from '../../database/schemas/resume.schema.js';
import { AiModule } from '../ai/ai.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Resume.name, schema: ResumeSchema },
    ]),
    AiModule,
  ],
  controllers: [ProfileInsightsController],
  providers: [ProfileInsightsService],
})
export class ProfileInsightsModule {}
