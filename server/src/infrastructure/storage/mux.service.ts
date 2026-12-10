import {
  Injectable,
  Logger,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Mux from '@mux/mux-node';
import { SpeechService } from './speech.service.js';

@Injectable()
export class MuxService {
  private readonly logger = new Logger(MuxService.name);
  private mux: Mux;

  constructor(
    private readonly configService: ConfigService,
    private readonly speechService: SpeechService,
  ) {
    const tokenId = this.configService.get<string>('MUX_TOKEN_ID');
    const tokenSecret = this.configService.get<string>('MUX_TOKEN_SECRET');
    const signingKeyId = this.configService.get<string>('MUX_SIGNING_KEY');
    const privateKeyB64 = this.configService.get<string>('MUX_PRIVATE_KEY');

    // Mask tokens for logging
    const maskedTokenId = tokenId
      ? `${tokenId.substring(0, 4)}...${tokenId.substring(tokenId.length - 4)}`
      : 'MISSING';

    this.logger.log(`Initializing MuxService with Token ID: ${maskedTokenId}`);

    if (!tokenId || !tokenSecret) {
      this.logger.error(
        'CRITICAL: Mux credentials missing. Video uploads will fail.',
      );
    }

    // Initialize Mux with all available keys
    let jwtPrivateKey: string | undefined = undefined;
    if (privateKeyB64) {
      const decodedKey = Buffer.from(privateKeyB64, 'base64').toString('utf8');
      const isValidPem =
        decodedKey.includes('-----BEGIN') &&
        decodedKey.includes('-----END') &&
        decodedKey.includes('PRIVATE KEY');

      if (isValidPem) {
        jwtPrivateKey = decodedKey;
      } else {
        this.logger.warn(
          'MUX_PRIVATE_KEY is not a valid PEM private key format (likely a dummy placeholder). JWT playback signing will be skipped.',
        );
      }
    }

    this.mux = new Mux({
      tokenId: tokenId || 'MISSING',
      tokenSecret: tokenSecret || 'MISSING',
      jwtSigningKey: signingKeyId,
      jwtPrivateKey,
    });
  }

  /**
   * Creates a Mux asset using a direct upload URL.
   * We use playback_policy: ['signed'] for private course content.
   */
  async createDirectUpload(isPrivate: boolean = true) {
    this.logger.log(
      `Creating Mux direct upload (Private Status: ${isPrivate})...`,
    );
    try {
      const upload = await this.mux.video.uploads.create({
        new_asset_settings: {
          playback_policy: [isPrivate ? 'signed' : 'public'],
          generated_subtitles: [
            {
              language_code: 'en',
              name: 'English (Auto)',
            },
          ],
        } as any,
        cors_origin: '*',
      });
      this.logger.log(`Mux direct upload created successfully: ${upload.id}`);
      return upload;
    } catch (error: any) {
      this.logger.error('Failed to create Mux direct upload', error);
      this.handleMuxError(error);
    }
  }

  /**
   * Retrieves text content of auto-generated subtitle tracks for an asset.
   * Used to feed subtitle content to AI for question generation.
   */
  async getSubtitleText(assetId: string): Promise<string> {
    try {
      const asset = await this.mux.video.assets.retrieve(assetId);
      const tracks = (asset as any).tracks || [];

      this.logger.log(
        `[SUBTITLE] Asset ${assetId} has ${tracks.length} tracks: ${JSON.stringify(tracks.map((t: any) => ({ id: t.id, type: t.type, status: t.status, text_type: t.text_type, text_source: t.text_source, name: t.name })))}}`,
      );

      // Match Mux auto-generated subtitle tracks only
      const subtitleTrack = tracks.find(
        (t: any) =>
          t.type === 'text' &&
          t.status === 'ready' &&
          (t.text_type === 'subtitles' ||
            t.text_source === 'generated_vod' ||
            t.name?.includes('Auto')),
      );

      if (!subtitleTrack || !subtitleTrack.id) {
        this.logger.warn(
          `[SUBTITLE] No ready subtitle track found for ${assetId}. Falling back to HLS transcription pipeline...`,
        );
        return this.getVideoTranscript(assetId);
      }

      this.logger.log(
        `[SUBTITLE] Found track: ${subtitleTrack.id} (source: ${subtitleTrack.text_source}, type: ${subtitleTrack.text_type})`,
      );

      const signedPlaybackId = asset.playback_ids?.find(
        (p: any) => p.policy === 'signed',
      )?.id;
      const publicPlaybackId = asset.playback_ids?.find(
        (p: any) => p.policy === 'public',
      )?.id;
      const playbackId =
        publicPlaybackId || signedPlaybackId || asset.playback_ids?.[0]?.id;
      if (!playbackId) {
        this.logger.error(
          '[SUBTITLE] No playback ID found! Falling back to HLS transcription...',
        );
        return this.getVideoTranscript(assetId);
      }

      const isSigned = !!signedPlaybackId;
      let vttUrl = `https://stream.mux.com/${playbackId}/text/${subtitleTrack.id}.vtt`;

      if (isSigned) {
        const token = await this.generatePlaybackToken(
          signedPlaybackId,
          'video',
        );
        if (token) {
          vttUrl += `?token=${token}`;
        } else {
          this.logger.warn(
            '[SUBTITLE] Could not generate signed token — attempting without token',
          );
        }
      }

      this.logger.log(`[SUBTITLE] Fetching VTT from: ${vttUrl}`);

      try {
        const response = await fetch(vttUrl, {
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) {
          this.logger.warn(
            `[SUBTITLE] VTT fetch failed: HTTP ${response.status}. Falling back to HLS transcription...`,
          );
          return this.getVideoTranscript(assetId);
        }
        const vttText = await response.text();
        this.logger.log(
          `[SUBTITLE] VTT fetched. Length: ${vttText.length} chars.`,
        );

        // Parse WebVTT to clean text
        const cleanText = vttText
          .split('\n')
          .filter(
            (line) =>
              line.trim() &&
              !line.includes('-->') &&
              !line.match(/^\d+$/) &&
              line !== 'WEBVTT' &&
              !line.startsWith('NOTE'),
          )
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        this.logger.log(
          `[SUBTITLE] Cleaned transcript length: ${cleanText.length} chars.`,
        );
        if (!cleanText || cleanText.length < 20) {
          this.logger.warn(
            `[SUBTITLE] Cleaned transcript is too short or empty. Falling back to HLS transcription...`,
          );
          return this.getVideoTranscript(assetId);
        }
        return cleanText;
      } catch (e: any) {
        this.logger.warn(
          `[SUBTITLE] VTT fetch/parse failed: ${e.message}. Falling back to HLS transcription...`,
        );
        return this.getVideoTranscript(assetId);
      }
    } catch (error: any) {
      this.logger.warn(
        `[SUBTITLE] Could not retrieve subtitle track for asset ${assetId}: ${error.message}. Falling back to HLS transcription...`,
      );
      return this.getVideoTranscript(assetId);
    }
  }

  async getVideoTranscript(assetId: string): Promise<string> {
    this.logger.log(
      `[TRANSCRIPT] Starting HLS transcript pipeline for Mux asset: ${assetId}`,
    );

    try {
      let asset = await this.mux.video.assets.retrieve(assetId);

      // If the asset is still preparing, wait/poll until it becomes ready or errored
      let pollCount = 0;
      const maxPolls = 2; // 2 polls * 3 seconds = 6 seconds max wait
      while (asset.status === 'preparing' && pollCount < maxPolls) {
        this.logger.log(
          `[TRANSCRIPT] Mux asset ${assetId} is still preparing (attempt ${pollCount + 1}/${maxPolls}). Waiting 3s...`,
        );
        await new Promise((resolve) => setTimeout(resolve, 3000));
        asset = await this.mux.video.assets.retrieve(assetId);
        pollCount++;
      }

      if (asset.status !== 'ready') {
        this.logger.error(
          `[TRANSCRIPT] Mux asset ${assetId} is not ready (status: ${asset.status})`,
        );
        return '';
      }

      const signedPlaybackId = asset.playback_ids?.find(
        (p: any) => p.policy === 'signed',
      )?.id;
      const publicPlaybackId = asset.playback_ids?.find(
        (p: any) => p.policy === 'public',
      )?.id;
      const playbackId =
        publicPlaybackId || signedPlaybackId || asset.playback_ids?.[0]?.id;

      if (!playbackId) {
        this.logger.error(
          `[TRANSCRIPT] No playback ID found for asset ${assetId}`,
        );
        return '';
      }

      const isSigned = !publicPlaybackId && !!signedPlaybackId;
      let hlsUrl = `https://stream.mux.com/${playbackId}.m3u8`;

      // For signed assets, append a JWT token
      if (isSigned) {
        this.logger.log(
          `[TRANSCRIPT] Asset is signed. Generating playback token...`,
        );
        const token = await this.generatePlaybackToken(playbackId, 'video');
        if (token) {
          hlsUrl = `https://stream.mux.com/${playbackId}.m3u8?token=${token}`;
        }
      }

      this.logger.log(
        `[TRANSCRIPT] Mux HLS URL: ${hlsUrl.substring(0, 80)}...`,
      );

      // Run the full HLS streaming ffmpeg → Whisper pipeline
      const transcript = await this.speechService.transcribeMuxVideo(hlsUrl);

      this.logger.log(
        `[TRANSCRIPT] ✅ Final transcript length: ${transcript.length} chars`,
      );
      return transcript;
    } catch (error: any) {
      this.logger.error(
        `[TRANSCRIPT] Pipeline failed for asset ${assetId}: ${error.message}`,
      );
      throw new Error(`Transcript generation failed: ${error.message}`);
    }
  }

  /**
   * @deprecated Use getVideoTranscript instead.
   * Kept for backward compatibility.
   */
  async transcribeAssetWhisperFallback(assetId: string): Promise<string> {
    this.logger.warn(
      `[DEPRECATED] transcribeAssetWhisperFallback called. Use getVideoTranscript.`,
    );
    return this.getVideoTranscript(assetId);
  }

  async getSubtitleTrack(
    assetId: string,
  ): Promise<{ trackId: string; languageCode?: string } | null> {
    try {
      const asset = await this.mux.video.assets.retrieve(assetId);
      const tracks = (asset as any).tracks || [];
      const subtitleTrack = tracks.find(
        (t: any) =>
          t.type === 'text' &&
          t.status === 'ready' &&
          (t.text_source === 'generated_vod' ||
            t.text_type === 'subtitles' ||
            t.text_type === 'closed_captions' ||
            t.name?.includes('Auto')),
      );
      if (!subtitleTrack?.id) return null;
      return {
        trackId: subtitleTrack.id,
        languageCode: subtitleTrack.language_code,
      };
    } catch (error: any) {
      this.logger.warn(
        `Could not retrieve subtitle track for asset ${assetId}: ${error.message}`,
      );
      return null;
    }
  }

  async getUpload(uploadId: string) {
    try {
      return await this.mux.video.uploads.retrieve(uploadId);
    } catch (error) {
      this.logger.error(`Failed to retrieve Mux upload: ${uploadId}`, error);
      this.handleMuxError(error);
    }
  }

  async getAsset(assetId: string) {
    try {
      return await this.mux.video.assets.retrieve(assetId);
    } catch (error) {
      this.logger.error(`Failed to retrieve Mux asset: ${assetId}`, error);
      this.handleMuxError(error);
    }
  }

  /**
   * Checks if a Mux asset is ready for playback.
   * Returns status info and indicates if asset can be played.
   */
  async getAssetStatus(
    assetId: string,
  ): Promise<{ isReady: boolean; status: string; playbackId?: string; error?: string }> {
    try {
      const asset = await this.mux.video.assets.retrieve(assetId);
      const status = (asset as any).status;
      const playbackId = (asset as any).playback_ids?.[0]?.id;

      const isReady = status === 'ready';

      if (!isReady) {
        this.logger.warn(
          `⚠️ Asset ${assetId} not ready yet. Status: ${status}. PlaybackId: ${playbackId || 'not available'}`,
        );
      }

      return {
        isReady,
        status,
        playbackId,
        error: isReady ? undefined : `Asset still ${status}. Please wait and try again.`,
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`❌ Failed to check asset status for ${assetId}: ${errorMsg}`, error);
      return {
        isReady: false,
        status: 'error',
        error: `Unable to check asset status: ${errorMsg}`,
      };
    }
  }

  async deleteAsset(assetId: string) {
    try {
      await this.mux.video.assets.delete(assetId);
      this.logger.log(`Mux asset deleted: ${assetId}`);
    } catch (error) {
      this.logger.error(`Failed to delete Mux asset: ${assetId}`, error);
      this.handleMuxError(error);
    }
  }

  async listAssets() {
    try {
      const assets = await this.mux.video.assets.list({ limit: 100 });
      return assets;
    } catch (error) {
      this.logger.error('Failed to list Mux assets', error);
      this.handleMuxError(error);
    }
  }

  /**
   * Generates a signed playback token for a playback ID.
   * @param type The type of token to generate ('video', 'thumbnail', 'gif', 'storyboard')
   */
  async generatePlaybackToken(
    playbackId: string,
    type: 'video' | 'thumbnail' | 'gif' | 'storyboard' = 'video',
  ): Promise<string | null> {
    const signingKeyId = this.configService.get<string>('MUX_SIGNING_KEY');
    const privateKeyB64 = this.configService.get<string>('MUX_PRIVATE_KEY');

    if (!signingKeyId || !privateKeyB64) {
      this.logger.warn(
        `⚠️ Mux signing credentials missing (MUX_SIGNING_KEY/MUX_PRIVATE_KEY). Playback tokens cannot be generated. Videos with signed playback policies will fail. Token type: ${type}, PlaybackID: ${playbackId}`,
      );
      return null;
    }

    try {
      const privateKey = Buffer.from(privateKeyB64, 'base64').toString('utf8');
      const isValidPem =
        privateKey.includes('-----BEGIN') &&
        privateKey.includes('-----END') &&
        privateKey.includes('PRIVATE KEY');

      if (!isValidPem) {
        return null;
      }

      return await this.mux.jwt.signPlaybackId(playbackId, {
        keyId: signingKeyId,
        keySecret: privateKey,
        expiration: '2h',
        type: type,
      });
    } catch (error) {
      this.logger.error(
        `❌ Failed to generate Mux ${type} token for ${playbackId}: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : '',
      );
      return null;
    }
  }

  /**
   * Creates a Mux Live Stream with WHIP and RTMP enabled.
   * When enableRecording=true, sets record:true so Mux automatically stores
   * the stream as a VOD asset and fires a video.asset.ready webhook when done.
   */
  async createLiveStream(
    isPrivate: boolean = false,
    enableRecording: boolean = false,
    passthrough?: string,
  ) {
    this.logger.log(
      `[Mux] Creating live stream (Private: ${isPrivate}, Recording: ${enableRecording})...`,
    );
    try {
      const playbackPolicy = [isPrivate ? 'signed' : 'public'] as any[];

      const stream = await this.mux.video.liveStreams.create({
        playback_policy: playbackPolicy,
        // record:true instructs Mux to automatically record the live stream
        // as a VOD asset once it ends. Mux will then fire video.asset.ready.
        ...(enableRecording ? { record: true } : {}),
        ...(passthrough ? { passthrough } : {}),
        new_asset_settings: {
          playback_policy: playbackPolicy,
          // Auto-generated English subtitles for all recordings.
          // Only useful for recordings, but harmless to include always.
          ...(enableRecording
            ? {
                generated_subtitles: [
                  { language_code: 'en' as any, name: 'English (Auto)' },
                ],
              }
            : {}),
        } as any,
        latency_mode: 'standard',
        reduced_latency: true,
      } as any);

      this.logger.log(
        `[Mux] Live stream created: ${stream.id}, playbackIds=${stream.playback_ids?.map((p: any) => p.id).join(', ')}`,
      );
      return stream;
    } catch (error) {
      this.logger.error('[Mux] Failed to create Mux live stream', error);
      this.handleMuxError(error);
    }
  }

  /**
   * Creates a Mux VOD asset from a completed live stream recording.
   * Called when a live stream ends and allowReplay is enabled.
   */
  async createVodFromLiveStream(
    liveStreamId: string,
    isPrivate: boolean = false,
  ): Promise<any> {
    this.logger.log(`Creating VOD asset from live stream: ${liveStreamId}`);
    try {
      // Retrieve the live stream to get its recording
      const liveStream =
        await this.mux.video.liveStreams.retrieve(liveStreamId);
      const recordings = (liveStream as any).recent_asset_ids || [];

      if (!recordings || recordings.length === 0) {
        this.logger.warn(`No recording found for live stream ${liveStreamId}`);
        return null;
      }

      // The recording is automatically created as an asset by Mux when new_asset_settings
      // is configured. We retrieve it directly from the live stream's recent assets.
      this.logger.log(
        `Live stream ${liveStreamId} has recordings: ${recordings.join(', ')}`,
      );
      return { recording_ids: recordings };
    } catch (error) {
      this.logger.error(
        `Failed to create VOD from live stream ${liveStreamId}`,
        error,
      );
      return null;
    }
  }

  /**
   * Creates a static rendition (MP4) for download from an existing Mux asset.
   */
  async requestStaticRendition(assetId: string): Promise<void> {
    try {
      await (this.mux.video.assets as any).createStaticRendition(assetId, {
        resolution: 'highest',
      });
      this.logger.log(`Requested static rendition for asset: ${assetId}`);
    } catch (e) {
      this.logger.warn(`Could not request static rendition for ${assetId}`);
    }
  }

  async getLiveStream(liveStreamId: string) {
    try {
      return await this.mux.video.liveStreams.retrieve(liveStreamId);
    } catch (error) {
      this.logger.error(
        `Failed to retrieve Mux live stream: ${liveStreamId}`,
        error,
      );
      this.handleMuxError(error);
    }
  }

  async deleteLiveStream(liveStreamId: string) {
    try {
      await this.mux.video.liveStreams.delete(liveStreamId);
      this.logger.log(`Mux live stream deleted: ${liveStreamId}`);
    } catch (error) {
      this.logger.error(
        `Failed to delete Mux live stream: ${liveStreamId}`,
        error,
      );
      this.handleMuxError(error);
    }
  }

  /**
   * Explicitly completes a Mux live stream to finalize the recording.
   * This triggers Mux to package the WHIP/RTMP segments into a VOD asset
   * and eventually fire the `video.asset.ready` webhook.
   */
  async completeLiveStream(liveStreamId: string): Promise<void> {
    this.logger.log(
      `[Mux] Completing live stream ${liveStreamId} to finalize recording...`,
    );
    try {
      // The Mux API allows switching a live stream to "completed" state,
      // which triggers automatic VOD packaging of any recorded segments.
      await this.mux.video.liveStreams.complete(liveStreamId);
      this.logger.log(
        `[Mux] Live stream ${liveStreamId} completed successfully.`,
      );
    } catch (error: any) {
      // "unprocessable_entity" typically means stream was already completed or had no data
      if (error?.status === 422 || error?.message?.includes('unprocessable')) {
        this.logger.warn(
          `[Mux] Live stream ${liveStreamId} could not be completed (may already be idle): ${error.message}`,
        );
      } else {
        this.logger.error(
          `[Mux] Failed to complete live stream ${liveStreamId}`,
          error,
        );
        this.handleMuxError(error);
      }
    }
  }

  async resetLiveStreamKey(liveStreamId: string) {
    try {
      return await this.mux.video.liveStreams.resetStreamKey(liveStreamId);
    } catch (error) {
      this.logger.error(
        `Failed to reset stream key for: ${liveStreamId}`,
        error,
      );
      this.handleMuxError(error);
    }
  }

  /**
   * Helper to map standard Mux API Errors to NestJS HttpExceptions.
   */
  private handleMuxError(error: any): never {
    const status = error.status || error.statusCode || 500;

    // Extract a clear, readable error message
    let message = error.message || 'Mux Service Error';
    if (
      error.error?.error?.messages &&
      Array.isArray(error.error.error.messages)
    ) {
      message = error.error.error.messages.join(', ');
    } else if (error.error?.messages && Array.isArray(error.error.messages)) {
      message = error.error.messages.join(', ');
    } else if (error.error?.error?.message) {
      message = error.error.error.message;
    } else if (error.error?.message) {
      message = error.error.message;
    }

    this.logger.error(`Mux API Error (Status ${status}): ${message}`);

    // Map to NestJS HttpExceptions so the API client gets the correct status and message
    switch (status) {
      case 400:
        throw new BadRequestException(message);
      case 401:
        throw new UnauthorizedException(message);
      case 403:
        throw new ForbiddenException(message);
      case 404:
        throw new NotFoundException(message);
      default:
        throw new InternalServerErrorException(message);
    }
  }

  /**
   * Retrieves real-time health metrics for a live stream from Mux.
   */
  async getLiveStreamHealth(liveStreamId: string) {
    try {
      // The Mux Node SDK provides access to health via video.liveStreams.retrieve
      // but for more detailed real-time telemetry, Mux Data metrics are often used.
      // For basic "is it healthy" info, retrieve() gives enough info.
      const stream = await this.mux.video.liveStreams.retrieve(liveStreamId);
      return {
        status: stream.status,
        reconnect_window: stream.reconnect_window,
        latency_mode: stream.latency_mode,
        // Map common health indicators
        health: (stream as any).health || 'unknown',
      };
    } catch (error) {
      this.logger.error(
        `Failed to fetch health for stream ${liveStreamId}`,
        error,
      );
      throw error;
    }
  }
}
