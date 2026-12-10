import { Module } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { AiGatewayService } from './gateway/ai-gateway.service.js';
import { MongooseModule } from '@nestjs/mongoose';

import { CostTracker } from './gateway/cost-tracker.js';
import { FallbackManager } from './gateway/fallback-manager.js';
import { AiConfigService } from './gateway/ai-config.service.js';

import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { TelemetryService } from './gateway/telemetry/telemetry.service.js';
import { Course, CourseSchema } from '../../database/schemas/course.schema.js';
import {
  ShadowingScore,
  ShadowingScoreSchema,
} from '../../database/schemas/shadowing-score.schema.js';
import {
  ShadowingChallenge,
  ShadowingChallengeSchema,
} from '../../database/schemas/shadowing-challenge.schema.js';
import {
  PracticeChallenge,
  PracticeChallengeSchema,
} from '../../database/schemas/practice-challenge.schema.js';
import {
  VideoTranscript,
  VideoTranscriptSchema,
} from '../../database/schemas/video-transcript.schema.js';
import { AiController } from './ai.controller.js';
import { ConfigModule } from '@nestjs/config';
import { VoiceService } from '../voice/voice.service.js';
import { Interview, InterviewSchema } from './schemas/interview.schema.js';

@Module({
  controllers: [AiController],
  imports: [
    MongooseModule.forFeature([
      { name: Interview.name, schema: InterviewSchema },
      { name: Course.name, schema: CourseSchema },
      { name: ShadowingScore.name, schema: ShadowingScoreSchema },
      { name: ShadowingChallenge.name, schema: ShadowingChallengeSchema },
      { name: PracticeChallenge.name, schema: PracticeChallengeSchema },
      { name: VideoTranscript.name, schema: VideoTranscriptSchema },
    ]),
    InfrastructureModule,
  ],
  providers: [
    AiService,
    AiGatewayService,
    AiConfigService,
    FallbackManager,
    CostTracker,
    TelemetryService,
    VoiceService,
  ],
  exports: [AiService, AiGatewayService],
})
export class AiModule { }
