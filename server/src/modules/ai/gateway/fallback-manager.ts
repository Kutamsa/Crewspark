import { Logger, Injectable } from '@nestjs/common';
import { AiConfigService } from './ai-config.service.js';

export interface RetryOptions {
  maxRetries: number;
  initialDelayMs: number;
}

@Injectable()
export class FallbackManager {
  private readonly logger = new Logger(FallbackManager.name);
  private primaryHealthy = true;
  private lastFailure: Date | null = null;

  constructor(private aiConfig: AiConfigService) {}

  /**
   * Executes a task with exponential backoff retry and model fallback
   */
  async withReliability<T>(
    task: (model: string) => Promise<T>,
  ): Promise<{ result: T; modelUsed: string }> {
    const primary = this.aiConfig.primaryModel;
    const fallback = this.aiConfig.fallbackModel;

    // 1. Try Primary with Retry
    try {
      if (this.shouldTryPrimary()) {
        const result = await this.executeWithRetry(primary, task);
        this.markPrimaryHealthy();
        return { result, modelUsed: primary };
      }
    } catch (error) {
      this.logger.error(
        `Primary model [${primary}] failed permanently: ${error.message}`,
      );
      this.markPrimaryUnhealthy();
    }

    // 2. Try Fallback if Primary failed or is cooling down
    this.logger.warn(`Switching to fallback model: ${fallback}`);
    try {
      const result = await this.executeWithRetry(fallback, task);
      return { result, modelUsed: fallback };
    } catch (error) {
      this.logger.error(
        `Critical Failure: Both Primary and Fallback models failed!`,
      );
      throw error;
    }
  }

  private async executeWithRetry<T>(
    model: string,
    task: (model: string) => Promise<T>,
    currentRetry = 0,
  ): Promise<T> {
    try {
      // Implement Timeout
      return await Promise.race([
        task(model),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('AI_TIMEOUT')),
            this.aiConfig.timeoutMs,
          ),
        ),
      ]);
    } catch (error) {
      if (this.isRetryable(error) && currentRetry < this.aiConfig.maxRetries) {
        const delay = Math.pow(2, currentRetry) * 1000;
        this.logger.warn(
          `Retry ${currentRetry + 1}/${this.aiConfig.maxRetries} for ${model} in ${delay}ms due to: ${error.message}`,
        );
        await new Promise((res) => setTimeout(res, delay));
        return this.executeWithRetry(model, task, currentRetry + 1);
      }
      throw error;
    }
  }

  private isRetryable(error: any): boolean {
    const message = error.message?.toLowerCase() || '';
    // Gemini specific error codes/messages
    if (message.includes('429') || message.includes('too many requests'))
      return true;
    if (message.includes('503') || message.includes('service unavailable'))
      return true;
    if (message.includes('504') || message.includes('gateway timeout'))
      return true;
    if (message.includes('ai_timeout')) return true;
    return false;
  }

  private shouldTryPrimary(): boolean {
    if (this.primaryHealthy) return true;
    // Circuit breaker: retry primary after 5 minutes if it was unhealthy
    const coldDownMs = 5 * 60 * 1000;
    if (
      this.lastFailure &&
      Date.now() - this.lastFailure.getTime() > coldDownMs
    ) {
      this.logger.log(
        'Circuit Breaker: Attempting to restore Primary model...',
      );
      return true;
    }
    return false;
  }

  private markPrimaryHealthy() {
    this.primaryHealthy = true;
    this.lastFailure = null;
  }

  private markPrimaryUnhealthy() {
    this.primaryHealthy = false;
    this.lastFailure = new Date();
  }
}
