import { Logger, OnModuleInit, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * AI Configuration Interface for Type Safety
 */
export interface IAiConfig {
  primaryModel: string;
  fallbackModel: string;
  maxRetries: number;
  timeoutMs: number;
  apiKey: string;
}

@Injectable()
export class AiConfigService implements IAiConfig {
  private readonly logger = new Logger(AiConfigService.name);

  constructor(private configService: ConfigService) {
    this.logDiagnostics();
  }

  private logDiagnostics() {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY') || '';
    const maskedKey = apiKey
      ? `${apiKey.substring(0, 4)}...${apiKey.slice(-4)}`
      : 'MISSING';

    this.logger.log('--- AI Configuration Diagnostics ---');
    this.logger.log(`Primary Model: ${this.primaryModel}`);
    this.logger.log(`Fallback Model: ${this.fallbackModel}`);
    this.logger.log(`Max Retries: ${this.maxRetries}`);
    this.logger.log(`Timeout: ${this.timeoutMs}ms`);
    this.logger.log(`API Key: ${maskedKey}`);
    this.logger.log('-----------------------------------');
  }

  get primaryModel(): string {
    return (
      this.configService.get<string>('AI_PRIMARY_MODEL') || 'gemini-2.5-flash'
    );
  }

  get fallbackModel(): string {
    return (
      this.configService.get<string>('AI_FALLBACK_MODEL') || 'gemini-2.5-pro'
    );
  }

  get maxRetries(): number {
    return this.configService.get<number>('AI_MAX_RETRIES') || 3;
  }

  get timeoutMs(): number {
    return this.configService.get<number>('AI_TIMEOUT_MS') || 30000;
  }

  get apiKey(): string {
    return this.configService.get<string>('GEMINI_API_KEY') || '';
  }
}
