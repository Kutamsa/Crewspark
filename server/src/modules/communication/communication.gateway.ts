import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { CommunicationService } from './communication.service.js';
import { AiService } from '../ai/ai.service.js';
import { VoiceService } from '../voice/voice.service.js';
import { JwtService } from '@nestjs/jwt';
import { getAllowedOrigins } from '../../config/cors.config.js';

enum SessionState {
  IDLE = 'idle',
  AI_SPEAKING = 'ai_speaking',
  USER_SPEAKING = 'user_speaking',
  PROCESSING = 'processing',
}

@WebSocketGateway({
  namespace: '/communication',
  maxHttpBufferSize: 1 * 1024 * 1024,
  cors: {
    origin: getAllowedOrigins(),
    credentials: true,
  },
  transports: ['websocket'],
})
export class CommunicationGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(CommunicationGateway.name);
  private sessions = new Map<
    string,
    {
      mode:
        | 'student'
        | 'professional'
        | 'interview'
        | 'live_coach'
        | 'roleplay';
      history: { role: string; text: string }[];
      state: SessionState;
      audioBuffer: Buffer;
      roleplayConfig?: {
        roleType: string;
        identity?: string;
        experienceLevel?: string;
        companyType?: string;
        difficulty?: string;
        jobTitle?: string;
        techStack?: string[];
        seniorityLevel?: string;
        customPrompt?: string;
        candidateName?: string;
      };
    }
  >();
  private liveSessions = new Map<string, any>(); // Store LiveSession objects

  // Helper to check audio levels
  private calculateRMS(buffer: Buffer): number {
    let sum = 0;
    const int16Buffer = new Int16Array(
      buffer.buffer,
      buffer.byteOffset,
      buffer.length / 2,
    );
    for (let i = 0; i < int16Buffer.length; i++) {
      sum += int16Buffer[i] * int16Buffer[i];
    }
    return Math.sqrt(sum / int16Buffer.length);
  }

  constructor(
    private communicationService: CommunicationService,
    private aiService: AiService,
    private voiceService: VoiceService,
    private jwtService: JwtService,
  ) {}

  handleConnection(client: Socket) {
    this.logger.log(`Communication Client connected: ${client.id}`);
    try {
      const token =
        client.handshake.auth?.token || client.handshake.query?.token;
      if (!token) {
        this.logger.warn(
          `Connection rejected: no token provided (${client.id})`,
        );
        client.disconnect(true);
        return;
      }

      const payload = this.jwtService.verify(token);
      // Attach user info to socket
      client.data.user = { userId: payload.sub || payload.userId };
      this.logger.log(
        `Client authenticated: ${client.id} for user ${client.data.user.userId}`,
      );
    } catch (error) {
      this.logger.warn(
        `Connection rejected: invalid token (${client.id}) - ${error.message}`,
      );
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Communication Client disconnected: ${client.id}`);
    this.sessions.delete(client.id);
    const liveSession = this.liveSessions.get(client.id);
    if (liveSession) {
      liveSession.close();
      this.liveSessions.delete(client.id);
    }
  }

  @SubscribeMessage('join_practice')
  async handleJoinPractice(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { mode: string },
  ) {
    this.logger.log(`Client ${client.id} joined practice mode: ${data.mode}`);
    this.sessions.set(client.id, {
      mode: data.mode as any,
      history: [],
      state: SessionState.IDLE,
      audioBuffer: Buffer.alloc(0),
    });

    client.emit('practice_started', { mode: data.mode });
  }

  @SubscribeMessage('sentence_correct')
  async handleSentenceCorrect(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { text: string; userId: string; tone?: string },
  ) {
    try {
      const authUserId = client.data?.user?.userId;
      if (!authUserId) {
        client.emit('error', { message: 'Unauthorized' });
        return;
      }
      data.userId = authUserId;

      const result = await this.communicationService.correctSentence(
        data.text,
        data.userId,
        data.tone,
      );
      client.emit('correction_result', result);
    } catch (error) {
      this.logger.error('Error correcting sentence:', error);
      client.emit('error', { message: 'Failed to correct sentence' });
    }
  }

  @SubscribeMessage('synthesize')
  async handleSynthesize(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { text: string },
  ) {
    try {
      const audioBuffer = await this.voiceService.textToSpeech(
        data.text,
        'female',
      );
      client.emit('synthesize_audio', {
        audio: audioBuffer.toString('base64'),
      });
    } catch (error) {
      this.logger.error('Error synthesizing speech:', error);
      client.emit('error', { message: 'Failed to synthesize speech' });
    }
  }

  @SubscribeMessage('generate_shadowing')
  async handleGenerateShadowing(@ConnectedSocket() client: Socket) {
    try {
      // 1. Generate text
      const sentence = await this.aiService.generateShadowingSentence();

      // 2. Generate audio
      const audioBuffer = await this.voiceService.textToSpeech(
        sentence,
        'female',
      );

      // 3. Send both
      client.emit('shadowing_challenge', {
        text: sentence,
        audio: audioBuffer.toString('base64'),
      });
    } catch (error) {
      this.logger.error('Error generating shadowing challenge:', error);
      client.emit('error', {
        message: 'Failed to generate shadowing challenge',
      });
    }
  }

  @SubscribeMessage('user_audio')
  async handleUserAudio(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { audio: string; userId: string }, // base64 audio
  ) {
    const authUserId = client.data?.user?.userId;
    if (!authUserId) {
      client.emit('error', { message: 'Unauthorized' });
      return;
    }
    data.userId = authUserId;

    if (data.audio) {
      const estimatedSize = (data.audio.length * 3) / 4;
      if (estimatedSize > 1 * 1024 * 1024) {
        // 1MB limit
        client.emit('error', { message: 'Audio payload size limit exceeded.' });
        return;
      }
    }

    const session = this.sessions.get(client.id);
    if (!session) {
      client.emit('error', {
        message: 'Session not found. Please join practice first.',
      });
      return;
    }

    try {
      const chunk = Buffer.from(data.audio, 'base64');
      const rms = this.calculateRMS(chunk);
      this.logger.debug(
        `First 30 bytes: ${chunk.slice(0, 30).toString('hex')}`,
      );
      if (Math.random() < 0.05) {
        // Sample logging to avoid spam
        this.logger.debug(
          `Received audio chunk size: ${chunk.length}, RMS: ${rms.toFixed(2)}`,
        );
      }
      if (rms === 0) {
        // this.logger.warn(`Received SILENT audio chunk from ${client.id}`);
      }

      const STT_THRESHOLD = 64000; // ~2 seconds of 16kHz 16-bit mono for better context

      // 1. LIVE COACH PATH
      if (session.mode === 'live_coach') {
        const liveSession = this.liveSessions.get(client.id);
        if (liveSession) {
          liveSession.sendAudio(chunk);
        }

        // Buffer for "Lively Text" STT
        session.audioBuffer = Buffer.concat([session.audioBuffer, chunk]);

        if (session.audioBuffer.length >= STT_THRESHOLD) {
          const audioToTranscribe = session.audioBuffer;
          session.audioBuffer = Buffer.alloc(0); // Reset buffer

          this.voiceService
            .speechToText(audioToTranscribe)
            .then((transcript) => {
              if (transcript.trim()) {
                client.emit('transcript', { text: transcript, isFinal: false }); // isFinal: false for partial feel
                // Calculate WPM locally for the dashboard
                const wordCount = transcript.split(' ').length;
                client.emit('live_feedback', { wpm: null, wordCount });
              }
            })
            .catch((err) => {
              this.logger.error('STT Error in live mode:', err);
              client.emit('error', { message: 'Speech-to-text failed' });
            });
        }
        return;
      }

      // 2. STANDARD PATH (Practice, Roleplay, etc.)
      // For standard modes, we also buffer to avoid spamming STT if the frontend sends small chunks
      // But usually standard modes might just record-and-send-all?
      // The frontend AudioRecorder sends streams. So we MUST buffer here too.

      session.audioBuffer = Buffer.concat([session.audioBuffer, chunk]);

      if (session.audioBuffer.length >= STT_THRESHOLD) {
        const audioToTranscribe = session.audioBuffer;
        session.audioBuffer = Buffer.alloc(0);

        const transcript =
          await this.voiceService.speechToText(audioToTranscribe);
        if (transcript.trim()) {
          client.emit('transcript', { text: transcript, isFinal: false });
        }
      }

      // Note: For "End of speech", we depend on "silence" or explicit stop?
      // The frontend 'AudioRecorder' is continuous.
      // Ideally frontend sends a "stop" event or we use VAD.
      // For now, this buffering gives us "Lively Text" updates.
    } catch (error) {
      this.logger.error('Error processing user audio:', error);
      client.emit('error', { message: 'Failed to process audio' });
    }
  }

  @SubscribeMessage('audio_stream_start')
  async handleAudioStreamStart(@ConnectedSocket() client: Socket) {
    const session = this.sessions.get(client.id);
    if (session) {
      session.audioBuffer = Buffer.alloc(0); // Reset buffer for new utterance
      this.logger.debug(`Audio stream started for ${client.id}`);
    }
  }

  @SubscribeMessage('audio_stream_end')
  async handleAudioStreamEnd(@ConnectedSocket() client: Socket) {
    const session = this.sessions.get(client.id);
    if (!session || session.audioBuffer.length === 0) return;

    try {
      const audioToTranscribe = session.audioBuffer;
      session.audioBuffer = Buffer.alloc(0);

      // For Live Coach, we might not need to flush to STT if we rely on Gemini's "turnComplete"?
      // But for Lively Text, we do.
      // For Standard modes, we DEFINITELY need this for the final transcript.

      if (session.mode === 'live_coach') {
        // Determine if we should transcribe the tail.
        // Gemini is continuous. But Lively Text needs tail.
        this.voiceService
          .speechToText(audioToTranscribe)
          .then((transcript) => {
            if (transcript.trim()) {
              client.emit('transcript', { text: transcript, isFinal: true });
            }
          })
          .catch(() => {});
      } else {
        const transcript =
          await this.voiceService.speechToText(audioToTranscribe);
        if (transcript.trim()) {
          client.emit('transcript', { text: transcript, isFinal: true });
        }
      }
    } catch (error) {
      this.logger.error('Error handling audio stream end:', error);
    }
  }
  @SubscribeMessage('start_roleplay')
  async handleStartRoleplay(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      roleType: string;
      experienceLevel?: string;
      companyType?: string;
      difficulty?: string;
      jobTitle?: string;
      techStack?: string[];
      seniorityLevel?: string;
      customPrompt?: string;
      candidateName?: string;
    },
  ) {
    const session = this.sessions.get(client.id);
    if (!session) {
      client.emit('error', {
        message: 'Session not found. Please join practice first.',
      });
      return;
    }

    try {
      // Store config in session (no identity yet — first turn)
      session.roleplayConfig = {
        roleType: data.roleType,
        experienceLevel: data.experienceLevel,
        companyType: data.companyType,
        difficulty: data.difficulty,
        jobTitle: data.jobTitle,
        techStack: data.techStack,
        seniorityLevel: data.seniorityLevel,
        customPrompt: data.customPrompt,
        candidateName: data.candidateName,
      };
      session.history = []; // Fresh history for new roleplay

      const prompt = `Start the conversation with a brief greeting. Introduce yourself.`;
      const stream = this.aiService.generateRoleplayResponseStream(
        session.roleplayConfig,
        prompt,
        session.history,
      );

      await this.streamAIResponse(client, stream, session);

      // Extract identity from first AI response for future turns
      const lastHistory = session.history[session.history.length - 1];
      if (lastHistory && lastHistory.role === 'model') {
        session.roleplayConfig.identity = lastHistory.text;
      }
    } catch (error) {
      this.logger.error('Error starting roleplay:', error);
      client.emit('error', { message: 'Failed to start roleplay' });
    }
  }

  @SubscribeMessage('roleplay_user_message')
  async handleRoleplayUserMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { text: string },
  ) {
    const session = this.sessions.get(client.id);
    if (!session || !session.roleplayConfig) {
      client.emit('error', {
        message: 'Session not found. Please start roleplay first.',
      });
      return;
    }

    try {
      session.history.push({ role: 'user', text: data.text });

      // Run feedback analysis in parallel with AI response
      const feedbackPromise = this.aiService.analyzeUserResponse(data.text);

      const stream = this.aiService.generateRoleplayResponseStream(
        session.roleplayConfig,
        data.text,
        session.history,
      );

      await this.streamAIResponse(client, stream, session);

      // Send feedback after response completes
      const feedback = await feedbackPromise;
      if (feedback.grammarFix || feedback.betterWay) {
        client.emit('roleplay_feedback', {
          grammarFix: feedback.grammarFix,
          betterWay: feedback.betterWay,
        });
      }
      // Always emit scores so the live panel updates
      client.emit('roleplay_scores', feedback.scores);
    } catch (error) {
      this.logger.error('Error handling roleplay user message:', error);
      client.emit('error', { message: 'Failed to process message' });
    }
  }

  @SubscribeMessage('user_text')
  async handleUserText(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { text: string; userId: string },
  ) {
    const authUserId = client.data?.user?.userId;
    if (!authUserId) {
      client.emit('error', { message: 'Unauthorized' });
      return;
    }
    data.userId = authUserId;

    // user_text is now primarily handled via HTTP for the new modes.
    // We keep this generic handler in case we need it, or for the "Live Text" if typed?
    // But for now, we'll disable the auto-response logic to align with the overhaul.
    this.logger.debug(
      'Received user_text via socket, ignoring standard AI flow as per overhaul.',
    );
  }

  private async streamAIResponse(
    client: Socket,
    stream: AsyncIterable<string>,
    session: any,
  ) {
    session.state = SessionState.AI_SPEAKING;
    let fullText = '';
    let sentenceBuffer = '';
    let isFirstChunk = true;

    try {
      for await (const chunk of stream) {
        fullText += chunk;
        sentenceBuffer += chunk;
        client.emit('ai_text_chunk', { text: chunk, isFirst: isFirstChunk });
        isFirstChunk = false;

        // Split by punctuation for sentence-based synthesis
        const sentenceEndRegex = /([.!?])\s+/;
        let match;
        while ((match = sentenceEndRegex.exec(sentenceBuffer)) !== null) {
          const end = match.index + match[1].length;
          const sentence = sentenceBuffer.slice(0, end).trim();
          sentenceBuffer = sentenceBuffer.slice(end);

          if (sentence) {
            await this.synthesizeAndStream(client, sentence, 'female'); // TODO: Make voice configurable
          }
        }
      }

      // Final bit
      if (sentenceBuffer.trim()) {
        await this.synthesizeAndStream(client, sentenceBuffer.trim(), 'female');
      }

      session.history.push({ role: 'model', text: fullText });
      client.emit('ai_response_complete');
    } catch (error) {
      this.logger.error('Error in AI streaming:', error);
    } finally {
      session.state = SessionState.USER_SPEAKING; // Ready for user again
    }
  }

  private async synthesizeAndStream(
    client: Socket,
    text: string,
    voice: 'male' | 'female',
  ) {
    try {
      const buffer = await this.voiceService.textToSpeech(text, voice);
      if (buffer && buffer.length > 0) {
        client.emit('ai_audio_chunk', {
          audio: buffer.toString('base64'),
        });
      }
    } catch (error) {
      this.logger.error('TTS Error during stream:', error);
    }
  }
}
