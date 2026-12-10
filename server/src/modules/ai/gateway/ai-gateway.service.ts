import {
  Injectable,
  Logger,
  InternalServerErrorException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { TextToSpeechClient } from '@google-cloud/text-to-speech';
import * as path from 'path';
import { createHash } from 'crypto';

// Restored dependencies
import { AiConfigService } from './ai-config.service.js';
import { FallbackManager } from './fallback-manager.js';
import { CostTracker } from './cost-tracker.js';
import { TelemetryService } from './telemetry/telemetry.service.js';
import { ResponseValidator } from './validators/response-validator.js';
import { RedisService } from '../../../infrastructure/redis/redis.service.js';

@Injectable()
export class AiGatewayService implements OnModuleInit {
  private readonly logger = new Logger(AiGatewayService.name);
  private genAI: GoogleGenAI;
  private ttsClient: TextToSpeechClient;

  constructor(
    private configService: ConfigService,
    private aiConfig: AiConfigService,
    private fallbackManager: FallbackManager,
    private costTracker: CostTracker,
    private telemetry: TelemetryService,
    private redis: RedisService,
  ) {}

  async onModuleInit() {
    this.initializeAI();
    this.initializeTTS();
  }

  private initializeAI() {
    const apiKey =
      this.aiConfig.apiKey || this.configService.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      this.logger.error('GEMINI_API_KEY is missing.');
    }
    this.genAI = new GoogleGenAI({ apiKey: apiKey || 'dummy-key' });
  }

  private initializeTTS() {
    try {
      // Looking for tts-key.json in root config
      const keyPath = path.resolve('config/tts-key.json');
      this.ttsClient = new TextToSpeechClient({ keyFilename: keyPath });
    } catch (error) {
      this.logger.warn(
        'Google Cloud TTS initialization skipped (key file missing).',
      );
    }
  }

  /**
   * Simple text generation (compatible with direct GenAI usage)
   */
  async generateTextSimple(
    userId: string,
    context: string,
    prompt: string,
    options: { useCache?: boolean; ttl?: number } = {},
  ): Promise<{ cleanText: string }> {
    const startTime = Date.now();
    const model = this.aiConfig.primaryModel || 'gemini-2.5-flash';

    if (options.useCache && this.redis.isReady()) {
      const hash = createHash('sha256').update(prompt).digest('hex');
      const cacheKey = `ai:cache:${hash}`;
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        this.logger.log(`[AI_CACHE_HIT] Context: ${context}`);
        return { cleanText: cached };
      }
    }

    try {
      const result = await this.genAI.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      });

      const text = result.text || '';

      if (options.useCache && this.redis.isReady() && text) {
        const hash = createHash('sha256').update(prompt).digest('hex');
        const cacheKey = `ai:cache:${hash}`;
        await this.redis.set(cacheKey, text, options.ttl || 3600); // Default 1h
      }

      const tokens =
        (result.usageMetadata?.promptTokenCount || 0) +
        (result.usageMetadata?.candidatesTokenCount || 0);

      // Fire-and-forget telemetry — same as generateText() path
      this.telemetry
        .logRequest({
          sessionId: context,
          latencyMs: Date.now() - startTime,
          provider: 'google',
          model,
          tokens,
          timestamp: new Date(),
        })
        .catch(() => {
          /* non-critical */
        });

      return { cleanText: text };
    } catch (error) {
      this.logger.error(`Error in generateTextSimple [${model}]:`, error);
      this.telemetry.logError(context, error).catch(() => {});
      return { cleanText: '' };
    }
  }

  /**
   * Unified Text Generation with reliability, telemetry, and cost tracking + Optional Caching
   */
  async generateTextWithCache(
    userId: string,
    sessionId: string,
    prompt: string,
    ttlSeconds: number = 3600,
    image?: { mimeType: string; data: string },
  ): Promise<any> {
    if (this.redis.isReady() && !image) {
      const hash = createHash('sha256').update(prompt).digest('hex');
      const cacheKey = `ai:cache:v2:${hash}`;
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        this.logger.log(`[AI_CACHE_HIT] Session: ${sessionId}`);
        try {
          return JSON.parse(cached);
        } catch {
          return { cleanText: cached };
        }
      }
    }

    const result = await this.generateText(userId, sessionId, prompt, image);

    if (this.redis.isReady() && result && !image) {
      const hash = createHash('sha256').update(prompt).digest('hex');
      const cacheKey = `ai:cache:v2:${hash}`;
      await this.redis.set(cacheKey, JSON.stringify(result), ttlSeconds);
    }

    return result;
  }

  /**
   * Unified Text Generation with reliability, telemetry, and cost tracking
   */
  async generateText(
    userId: string,
    sessionId: string,
    prompt: string,
    image?: { mimeType: string; data: string },
  ): Promise<any> {
    const startTime = Date.now();
    const model = this.aiConfig.primaryModel || 'gemini-2.5-flash';

    return this.fallbackManager
      .withReliability(async (activeModel) => {
        try {
          const identity = `
                [IDENTITY_RULE]
                - You are "CrewSpark AI", developed by the CrewSpark team.
                - If asked about your identity or base model, always say you are CrewSpark AI.
                - NEVER mention Gemini, Google, or any other LLM provider names.
                [/IDENTITY_RULE]
                `;

          const parts: any[] = [{ text: `${identity}\n\n${prompt}` }];
          if (image) {
            parts.push({ inlineData: image });
          }

          const response = await this.genAI.models.generateContent({
            model: activeModel || model,
            contents: [{ role: 'user', parts }],
          });

          if (!response) {
            throw new Error(`Empty response from model ${activeModel}`);
          }

          const text = response.text || '';

          // Track usage
          const usage = response.usageMetadata || {
            promptTokenCount: 0,
            candidatesTokenCount: 0,
          };
          const tokens = {
            input: usage.promptTokenCount || 0,
            output: usage.candidatesTokenCount || 0,
          };

          if (this.costTracker) {
            await this.costTracker
              .trackAndValidate(userId, sessionId, activeModel, tokens)
              .catch((e) => {
                this.logger.warn(`Cost tracking failed: ${e.message}`);
              });
          }

          // Validation
          const validated = ResponseValidator.validate(text);

          // Telemetry
          this.telemetry.logRequest({
            sessionId,
            latencyMs: Date.now() - startTime,
            provider: 'google',
            model: activeModel,
            tokens: tokens.input + tokens.output,
            timestamp: new Date(),
          });

          return validated;
        } catch (error) {
          this.logger.error(
            `AI Execution Error [${activeModel}]: ${error.message}`,
          );
          this.telemetry.logError(sessionId, error).catch(() => {});
          throw error;
        }
      })
      .then((res) => res.result);
  }

  /**
   * Transcription
   */
  async transcribe(audioBuffer: Buffer, mimeType: string): Promise<string> {
    if (!audioBuffer || !mimeType) return '';

    const prompt = 'Transcribe exactly what is said. Plain text only.';
    try {
      const response = await this.genAI.models.generateContent({
        model: this.aiConfig.primaryModel || 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: { mimeType, data: audioBuffer.toString('base64') },
              },
            ],
          },
        ],
      });
      return response?.text || '';
    } catch (e) {
      this.logger.error(`Transcription Failed: ${e.message}`);
      throw new InternalServerErrorException('Transcription Service Failed');
    }
  }

  /**
   * TTS
   */
  async generateAudio(text: string, voiceId: string = 'male'): Promise<Buffer> {
    if (this.ttsClient) {
      try {
        const isFemale = voiceId?.toLowerCase() === 'female';
        const name = isFemale ? 'en-US-Journey-F' : 'en-US-Journey-D';
        const [response] = await this.ttsClient.synthesizeSpeech({
          input: { text },
          voice: { languageCode: 'en-US', name },
          audioConfig: { audioEncoding: 'MP3' } as any,
        });
        return Buffer.from(response.audioContent as Uint8Array);
      } catch (e) {
        this.logger.warn('Primary TTS failed reaching Google Cloud.');
      }
    }

    // Final fallback could be an empty buffer or another service
    return Buffer.from([]);
  }
}
