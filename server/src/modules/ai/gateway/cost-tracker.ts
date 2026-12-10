import {
  Logger,
  Injectable,
  Inject,
  InternalServerErrorException,
} from '@nestjs/common';
import { RedisService } from '../../../infrastructure/redis/redis.service.js';

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
}

@Injectable()
export class CostTracker {
  private readonly logger = new Logger(CostTracker.name);
  private readonly KEY_PREFIX = 'ai:cost:';

  // Approximate costs per 1k tokens (adjust based on provider)
  private readonly RATES = {
    'gemini-2.5-flash': { input: 0.000075, output: 0.0003 },
    'gemini-2.5-pro': { input: 0.0035, output: 0.0105 },
    'gemini-1.5-flash': { input: 0.000075, output: 0.0003 },
    'gemini-1.5-pro': { input: 0.0035, output: 0.0105 },
  };

  private readonly LIMITS = {
    PER_INTERVIEW: 5.0, // $5 max per interview
    PER_USER_MONTH: 50.0, // $50 max per user per month
  };

  constructor(private readonly resilience: RedisService) {}

  /**
   * Track usage and check limits
   */
  async trackAndValidate(
    userId: string,
    sessionId: string,
    model: string,
    tokens: { input: number; output: number },
  ): Promise<void> {
    const cost = this.calculateCost(model, tokens);
    const userMonthKey = `${this.KEY_PREFIX}user:${userId}:${new Date().toISOString().slice(0, 7)}`;
    const sessionKey = `${this.KEY_PREFIX}session:${sessionId}`;

    try {
      const [userTotal, sessionTotal] = await Promise.all([
        this.resilience.incrbyfloat(userMonthKey, cost),
        this.resilience.incrbyfloat(sessionKey, cost),
      ]);

      await Promise.all([
        this.resilience.expire(userMonthKey, 30 * 24 * 3600),
        this.resilience.expire(sessionKey, 24 * 3600),
      ]);

      this.logger.log(
        `[Cost] Session=${sessionId} Cost=${cost.toFixed(6)} TotalSession=${Number(sessionTotal).toFixed(4)} TotalUser=${Number(userTotal).toFixed(4)}`,
      );

      if (Number(sessionTotal) > this.LIMITS.PER_INTERVIEW) {
        throw new InternalServerErrorException(
          'AI Budget Exceeded: Session Limit reached.',
        );
      }

      if (Number(userTotal) > this.LIMITS.PER_USER_MONTH) {
        throw new InternalServerErrorException(
          'AI Budget Exceeded: Monthly User Limit reached.',
        );
      }
    } catch (err) {
      if (
        err instanceof InternalServerErrorException &&
        err.message.includes('AI Budget Exceeded')
      ) {
        throw err;
      }
      this.logger.warn(
        `Redis unavailable, usage tracking for session ${sessionId} skipped (Graceful Degradation)`,
      );
    }
  }

  private calculateCost(
    model: string,
    tokens: { input: number; output: number },
  ): number {
    const rate = this.RATES[model] || this.RATES['gemini-2.5-flash'];
    return tokens.input * rate.input + tokens.output * rate.output;
  }

  async getMonthlyUsage(userId: string): Promise<number> {
    const key = `${this.KEY_PREFIX}user:${userId}:${new Date().toISOString().slice(0, 7)}`;
    try {
      const val = await this.resilience.get(key);
      return val ? parseFloat(val) : 0;
    } catch {
      return 0;
    }
  }
}
