import { Controller, Get, Param } from '@nestjs/common';
import { VoiceTimelineService } from './voice-timeline.service.js';

@Controller('debug/voice')
export class VoiceDebugController {
  constructor(private readonly timeline: VoiceTimelineService) {}

  @Get(':sessionId/:turnId')
  getTurnTimeline(
    @Param('sessionId') sessionId: string,
    @Param('turnId') turnId: string,
  ) {
    return this.timeline.getTimeline(sessionId, turnId);
  }

  @Get(':sessionId')
  getSessionTimeline(@Param('sessionId') sessionId: string) {
    return this.timeline.getSessionTimeline(sessionId);
  }
}
