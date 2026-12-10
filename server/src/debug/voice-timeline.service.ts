import { Injectable, Logger } from '@nestjs/common';
import { VoiceEvent, VoiceTimelineEvent } from './voice-events.js';

@Injectable()
export class VoiceTimelineService {
  private readonly logger = new Logger(VoiceTimelineService.name);
  // storage: sessionId -> turnId -> events[]
  private timelines = new Map<string, Map<string, VoiceTimelineEvent[]>>();

  // Cleanup interval
  constructor() {
    setInterval(() => this.cleanupOldSessions(), 1000 * 60 * 30); // 30 mins
  }

  log(sessionId: string, turnId: string, type: VoiceEvent, meta?: any) {
    if (!sessionId || !turnId) return;

    if (!this.timelines.has(sessionId)) {
      this.timelines.set(sessionId, new Map());
    }
    const sessionMap = this.timelines.get(sessionId)!;

    if (!sessionMap.has(turnId)) {
      sessionMap.set(turnId, []);
    }

    const event: VoiceTimelineEvent = {
      type,
      timestamp: Date.now(),
      meta,
      sessionId,
      turnId,
    };

    sessionMap.get(turnId)!.push(event);
  }

  getTimeline(sessionId: string, turnId: string): VoiceTimelineEvent[] {
    return this.timelines.get(sessionId)?.get(turnId) || [];
  }

  getSessionTimeline(sessionId: string): Record<string, VoiceTimelineEvent[]> {
    const sessionMap = this.timelines.get(sessionId);
    if (!sessionMap) return {};
    // Map to object
    const result: Record<string, VoiceTimelineEvent[]> = {};
    for (const [key, value] of sessionMap.entries()) {
      result[key] = value;
    }
    return result;
  }

  private cleanupOldSessions() {
    // Simple cleanup for now
    if (this.timelines.size > 1000) {
      this.timelines.clear();
      this.logger.log('Cleared timeline cache');
    }
  }
}
