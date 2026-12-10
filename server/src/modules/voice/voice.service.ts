import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TextToSpeechClient } from '@google-cloud/text-to-speech';
import { SpeechClient } from '@google-cloud/speech';
import * as path from 'path';
import * as fs from 'fs';

@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);
  private ttsClient: TextToSpeechClient;
  private sttClient: SpeechClient;

  constructor(private configService: ConfigService) {
    this.initializeClients();
  }

  private initializeClients() {
    try {
      const possiblePaths = [
        path.join(process.cwd(), 'config/tts-key.json'),
        path.join(process.cwd(), 'src/config/tts-key.json'),
        path.join(process.cwd(), 'tts-key.json'),
      ];

      let keyFilename: string | null = null;
      for (const p of possiblePaths) {
        if (fs.existsSync(p)) {
          keyFilename = p;
          break;
        }
      }

      const options: any = {};
      if (keyFilename) {
        options.keyFilename = keyFilename;
        this.logger.log(`Using Google Cloud key: ${keyFilename}`);
      } else if (this.configService.get('GOOGLE_APPLICATION_CREDENTIALS')) {
        this.logger.log(
          'Using GOOGLE_APPLICATION_CREDENTIALS for Google Cloud',
        );
      } else {
        this.logger.warn(
          'Google Cloud key file not found. Checked: ' +
            possiblePaths.join(', '),
        );
        this.logger.warn(
          'Voice features will be disabled. Ensure GOOGLE_APPLICATION_CREDENTIALS is set in .env or tts-key.json exists.',
        );
        return;
      }

      this.ttsClient = new TextToSpeechClient(options);
      this.sttClient = new SpeechClient(options);
      this.logger.log('Google TTS and STT clients initialized');
    } catch (error) {
      this.logger.error('Failed to initialize Google Cloud clients:', error);
    }
  }

  async textToSpeech(
    text: string,
    voicePreference: 'male' | 'female',
  ): Promise<Buffer> {
    try {
      if (!this.ttsClient) {
        throw new Error('TTS Client not initialized');
      }

      // Clean up markdown markers (like **, *, __, _, `) so TTS doesn't read them
      const cleanText = text.replace(/[*_`]/g, '').trim();

      this.logger.debug(
        `TTS Request: ${cleanText.substring(0, 50)}... (Voice: ${voicePreference})`,
      );

      const voiceName =
        voicePreference === 'male'
          ? 'en-US-Neural2-D' // High-fidelity Male
          : 'en-US-Neural2-F'; // High-fidelity Female

      const request = {
        input: { text: cleanText },
        voice: {
          languageCode: 'en-US',
          name: voiceName,
        },
        audioConfig: {
          audioEncoding: 'MP3' as const,
          pitch: 0,
          speakingRate: 1.05, // Slightly faster for more natural feel
        },
      };

      const [response] = await this.ttsClient.synthesizeSpeech(request);

      if (!response.audioContent) {
        throw new Error('No audio content received');
      }

      return Buffer.from(response.audioContent);
    } catch (error) {
      this.logger.error('Google TTS Error:', error);
      throw new Error('TTS Service Failed or Misconfigured');
    }
  }

  async speechToText(
    audioBuffer: Buffer,
    encoding?: 'LINEAR16' | 'WEBM_OPUS',
  ): Promise<string> {
    try {
      if (!this.sttClient) {
        throw new Error('STT Client not initialized');
      }

      this.logger.debug(
        `STT Request: ${audioBuffer.length} bytes, Encoding: ${encoding || 'LINEAR16'}`,
      );

      const config: any = {
        languageCode: 'en-US',
      };

      if (encoding === 'WEBM_OPUS') {
        config.encoding = 'WEBM_OPUS';
        config.sampleRateHertz = 48000; // Opus is usually 48kHz
      } else {
        config.encoding = 'LINEAR16';
        config.sampleRateHertz = 16000;
      }

      const request = {
        audio: {
          content: audioBuffer.toString('base64'),
        },
        config: config,
      };

      const [response] = await this.sttClient.recognize(request);
      const transcription = (response.results || [])
        .map((result) => result.alternatives?.[0]?.transcript || '')
        .join('\n');

      this.logger.debug(`Transcription result: ${transcription}`);
      if (!transcription) {
        this.logger.debug(
          `Empty transcription. Raw results: ${JSON.stringify(response.results)}`,
        );
      }
      return transcription || '';
    } catch (error) {
      this.logger.error('STT Error:', error);
      return '';
    }
  }
}
