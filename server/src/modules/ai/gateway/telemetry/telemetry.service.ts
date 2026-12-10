import { Logger, Injectable, Inject } from '@nestjs/common';
import { RedisService } from '../../../../infrastructure/redis/redis.service.js';

export interface AiMetrics {
  sessionId: string;
  tokens?: number;
  latencyMs: number;
  provider: string;
  model: string;
  timestamp: Date;
}

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);
  private readonly METRIC_PREFIX = 'ai:metrics:';

  constructor(private readonly resilience: RedisService) {}

  async logRequest(metrics: AiMetrics): Promise<void> {
    this.logger.log(
      `[AI_USAGE] Session: ${metrics.sessionId} | Model: ${metrics.model} | Latency: ${metrics.latencyMs}ms`,
    );

    const key = `${this.METRIC_PREFIX}global:usage`;
    const modelKey = `${this.METRIC_PREFIX}model:${metrics.model}`;

    try {
      await Promise.all([
        this.resilience.hincrby(key, 'total_requests', 1),
        this.resilience.hincrby(key, 'total_tokens', metrics.tokens || 0),
        this.resilience.hincrby(modelKey, 'requests', 1),
        this.resilience.hincrby(modelKey, 'tokens', metrics.tokens || 0),
      ]);
    } catch {}
  }

  async logError(sessionId: string, error: any): Promise<void> {
    const errMsg = error.message || error;
    this.logger.error(`[AI_ERROR] Session: ${sessionId} | Error: ${errMsg}`);

    const key = `${this.METRIC_PREFIX}global:errors`;
    try {
      await this.resilience.hincrby(key, 'total_errors', 1);
    } catch {}
  }
}
