import { Module, Global } from '@nestjs/common';
import { VoiceTimelineService } from './voice-timeline.service.js';
import { VoiceDebugController } from './voice-debug.controller.js';

@Global()
@Module({
  controllers: [VoiceDebugController],
  providers: [VoiceTimelineService],
  exports: [VoiceTimelineService],
})
export class DebugModule {}
