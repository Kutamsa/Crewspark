import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { GoogleGenAI } from '@google/genai';

const execFileAsync = promisify(execFile);

// Fallback to global binaries if static ones are not available
const FFMPEG_BIN = (ffmpegPath as unknown as string) || 'ffmpeg';
const FFPROBE_BIN = (ffprobeStatic?.path as unknown as string) || 'ffprobe';

@Injectable()
export class SpeechService {
  private readonly logger = new Logger(SpeechService.name);
  private readonly genAI: GoogleGenAI;

  constructor(private readonly configService: ConfigService) {
    const apiKey =
      this.configService.get<string>('GEMINI_API_KEY') || 'dummy-key';
    this.genAI = new GoogleGenAI({ apiKey });
  }

  // ─── STEP 1: Extract audio directly from stream URL using ffmpeg ────────────
  private async extractAudioWithFfmpeg(streamUrl: string): Promise<string> {
    const tmpDir = os.tmpdir();
    const audioPath = path.join(tmpDir, `mux_audio_${Date.now()}.mp3`);

    this.logger.log(
      `[FFMPEG] Streaming and extracting audio from URL: ${streamUrl.substring(0, 100)}...`,
    );
    this.logger.log(`[FFMPEG] Output audio path: ${audioPath}`);
    this.logger.log(`[FFMPEG] Using ffmpeg binary: ${FFMPEG_BIN}`);

    try {
      // Use ffmpeg to read the stream directly (HLS or MP4) and extract audio as MP3 (16kHz mono)
      const { stdout, stderr } = await execFileAsync(
        FFMPEG_BIN,
        [
          '-i',
          streamUrl,
          '-vn', // No video
          '-acodec',
          'libmp3lame', // MP3 codec
          '-ar',
          '16000', // 16kHz sample rate (optimal for speech recognition)
          '-ac',
          '1', // Mono channel
          '-ab',
          '64k', // 64kbps bitrate
          '-y', // Overwrite output
          audioPath,
        ],
        { timeout: 180000 },
      ); // 3-minute timeout for streaming and extracting

      const stats = fs.statSync(audioPath);
      const durationMs = await this.getAudioDuration(audioPath);

      this.logger.log(`[FFMPEG] ✅ Audio extraction complete!`);
      this.logger.log(`[FFMPEG] Audio file: ${audioPath}`);
      this.logger.log(
        `[FFMPEG] Audio size: ${(stats.size / 1024).toFixed(1)} KB`,
      );
      this.logger.log(
        `[FFMPEG] Audio duration: ${durationMs.toFixed(1)} seconds`,
      );

      if (stats.size < 1000) {
        throw new Error(
          'Extracted audio file is too small — stream may have no audio track',
        );
      }

      return audioPath;
    } catch (err: any) {
      this.logger.error(`[FFMPEG] Audio extraction failed: ${err.message}`);
      if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
      throw new Error(`ffmpeg audio extraction failed: ${err.message}`);
    }
  }

  // ─── Get audio duration via ffprobe ─────────────────────────────────────────
  private async getAudioDuration(audioPath: string): Promise<number> {
    this.logger.log(`[FFPROBE] Using ffprobe binary: ${FFPROBE_BIN}`);
    try {
      const { stdout } = await execFileAsync(
        FFPROBE_BIN,
        [
          '-v',
          'error',
          '-show_entries',
          'format=duration',
          '-of',
          'default=noprint_wrappers=1:nokey=1',
          audioPath,
        ],
        { timeout: 10000 },
      );
      return parseFloat(stdout.trim()) || 0;
    } catch (err: any) {
      this.logger.warn(`[FFPROBE] Failed to get duration: ${err.message}`);
      return 0;
    }
  }

  // ─── STEP 2: Send audio file to Gemini ──────────────────────────────────────
  private async sendToGemini(audioPath: string): Promise<string> {
    const stats = fs.statSync(audioPath);
    // Explicitly use gemini-2.5-flash for audio transcription to avoid strict Pro quota limits
    const model = 'gemini-2.5-flash';
    this.logger.log(
      `[GEMINI-TRANSCRIPT] Transcribing audio with model: ${model}...`,
    );
    this.logger.log(
      `[GEMINI-TRANSCRIPT] Audio file size: ${(stats.size / 1024).toFixed(1)} KB`,
    );

    const audioBuffer = fs.readFileSync(audioPath);

    const prompt = `You are a professional transcription assistant. 
Carefully listen to this audio and transcribe ALL spoken content verbatim.
Return ONLY the transcribed text, no timestamps, no speaker labels, no additional commentary.
If there is no speech, return an empty string.`;

    const response = await this.genAI.models.generateContent({
      model: model,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: 'audio/mp3',
                data: audioBuffer.toString('base64'),
              },
            },
          ],
        },
      ],
    });

    const transcript = response.text || '';
    this.logger.log(`[GEMINI-TRANSCRIPT] ✅ Gemini response received!`);
    this.logger.log(
      `[GEMINI-TRANSCRIPT] Transcript length: ${transcript.length} chars`,
    );
    this.logger.log(
      `[GEMINI-TRANSCRIPT] Transcript preview: "${transcript.substring(0, 400)}"`,
    );

    return transcript.trim();
  }

  // ─── MAIN: Full pipeline: Mux Stream URL → ffmpeg → Gemini → transcript ──────
  /**
   * Streams audio directly from Mux HLS, extracts via ffmpeg,
   * and transcribes using Gemini (model configured via AI_FALLBACK_MODEL env var).
   */
  async transcribeMuxVideo(muxPlaybackUrl: string): Promise<string> {
    let audioPath: string | null = null;

    try {
      this.logger.log('═══════════════════════════════════════════════════');
      this.logger.log(
        '[TRANSCRIPT] Starting full ffmpeg HLS → Gemini pipeline',
      );
      this.logger.log(
        `[TRANSCRIPT] Mux HLS URL: ${muxPlaybackUrl.substring(0, 80)}...`,
      );

      // Step 1: Stream and extract audio with ffmpeg directly
      audioPath = await this.extractAudioWithFfmpeg(muxPlaybackUrl);

      // Step 2: Send to Gemini
      const transcript = await this.sendToGemini(audioPath);

      this.logger.log(
        `[TRANSCRIPT] ✅ Pipeline complete! Transcript length: ${transcript.length} chars`,
      );
      this.logger.log('═══════════════════════════════════════════════════');

      return transcript;
    } finally {
      // Always clean up temp files
      if (audioPath && fs.existsSync(audioPath)) {
        fs.unlinkSync(audioPath);
        this.logger.log(`[FFMPEG] Cleaned up temp audio: ${audioPath}`);
      }
    }
  }

  /**
   * Legacy method: Kept for backward compatibility.
   */
  async transcribeUrl(hlsUrl: string): Promise<string> {
    this.logger.warn(
      '[GEMINI] transcribeUrl called (legacy). Recommend using transcribeMuxVideo instead.',
    );
    return '';
  }

  /**
   * Legacy method: Kept for backward compatibility.
   */
  async transcribeUrlWhisper(hlsUrl: string): Promise<string> {
    this.logger.warn(
      '[GEMINI] transcribeUrlWhisper called (legacy). Recommend using transcribeMuxVideo instead.',
    );
    return '';
  }
}
