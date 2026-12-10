import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Res,
  Header,
  UnauthorizedException,
  NotFoundException,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { GoogleGenAI, Modality } from '@google/genai';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AiService } from './ai.service.js';
import { VoiceService } from '../voice/voice.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  ShadowingScore,
  ShadowingScoreDocument,
} from '../../database/schemas/shadowing-score.schema.js';

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  private client: GoogleGenAI;
  private readonly logger = new Logger(AiController.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly aiService: AiService,
    private readonly voiceService: VoiceService,
    @InjectModel(ShadowingScore.name)
    private shadowingScoreModel: Model<ShadowingScoreDocument>,
  ) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not set');
    }
    this.client = new GoogleGenAI({ apiKey, apiVersion: 'v1alpha' });
  }

  @Get('session/:id')
  async getSession(@Req() req, @Param('id') id: string) {
    const user = req.user;
    const userId = user?.userId || user?.sub || user?._id || user?.id;
    if (!userId) throw new UnauthorizedException('User identity missing');

    const interview = await this.aiService.getInterview(id, userId);
    if (!interview) throw new NotFoundException('Session not found');
    return interview;
  }

  @Post('transcribe')
  @HttpCode(HttpStatus.OK)
  async transcribeAndRespond(@Req() req: any) {
    // NOTE: For 'multipart/form-data', ensure Fastify adapter is configured or use raw handling.
    // Assuming standard fastify multipart or previously working setup.
    // If the upstream uses req.file(), we use that.

    let buffer, mimeType;

    // Handle file extraction safely
    try {
      const data = await req.file();
      if (data) {
        buffer = await data.toBuffer();
        mimeType = data.mimetype;
      }
    } catch (e) {
      // If body parser handled it differently
    }

    if (!buffer) {
      throw new Error('No audio file found');
    }

    // Security: Limit audio size to 5MB
    if (buffer.length > 5 * 1024 * 1024) {
      throw new Error('Audio file too large (max 5MB)');
    }

    // We might need interviewId here too
    // For now, this just exposes the raw transcribe,
    // BUT ideally this should be part of a 'message' flow if audio is sent.

    const text = await this.aiService.transcribeAudio(buffer, mimeType);
    return { text };
  }

  @Post('speech')
  @Header('Content-Type', 'audio/mpeg')
  async generateSpeech(
    @Body() body: { text: string; voice?: string },
    @Res() res: FastifyReply,
  ) {
    const text = body.text || 'Test audio';
    const voice = body.voice || 'male';
    try {
      const audioBuffer = await this.aiService.generateAudio(text, voice);
      res.send(audioBuffer);
    } catch (error) {
      console.error('Speech generation error:', error);
      res.status(500).send({ error: 'TTS generation failed' });
    }
  }

  @Post('interview-questions')
  @HttpCode(HttpStatus.OK)
  async generateQuestions(
    @Body() body: { type: string; resumeText: string; roundType: string },
  ) {
    // const questions = await this.aiService.generateResumeQuestionsSimple(body.resumeText, body.roundType);
    const questions = await this.aiService.generateResumeQuestions(
      body.resumeText,
      body.roundType,
    );
    return { questions };
  }

  @Post('ask-doubt')
  @HttpCode(HttpStatus.OK)
  async askDoubt(
    @Req() req,
    @Body()
    body: {
      courseId?: string;
      lectureId?: string;
      question: string;
      image?: string;
      history?: any[];
    },
  ) {
    const user = req.user;
    const userId = user?.userId || user?.sub || user?._id || user?.id;
    if (!userId) throw new UnauthorizedException('User identity missing');

    return this.aiService.askDoubt(
      userId,
      body.courseId,
      body.lectureId,
      body.question,
      body.image,
      body.history,
    );
  }
  @Post('solve-exam-question')
  @HttpCode(HttpStatus.OK)
  async solveExamQuestion(@Body() body: { question: any }) {
    // Service already returns { correctAnswer, explanation } — spread directly.
    // DO NOT wrap in another { correctAnswer: ... } or the frontend receives
    // { correctAnswer: { correctAnswer: "...", explanation: "..." } } (double-nested).
    const result = await this.aiService.solveExamQuestion(body.question);
    return result;
  }

  @Post('parse-resume')
  @HttpCode(HttpStatus.OK)
  async parseResume(@Req() req: any) {
    let buffer, mimeType;

    try {
      const data = await req.file();
      if (data) {
        buffer = await data.toBuffer();
        mimeType = data.mimetype;
      }
    } catch (e) {
      this.logger.error('Error extracting file from request:', e);
    }

    if (!buffer) {
      throw new BadRequestException('No resume file found');
    }

    if (buffer.length > 10 * 1024 * 1024) {
      throw new BadRequestException('Resume file too large (max 10MB)');
    }

    // Resume builder — returns {basics, work, education, skills, projects, certifications, languages}
    return this.aiService.parseResumeWithFile(buffer, mimeType);
  }

  @Post('parse-resume-for-job')
  @HttpCode(HttpStatus.OK)
  async parseResumeForJob(@Req() req: any) {
    let buffer, mimeType, filename;

    try {
      const data = await req.file();
      if (data) {
        buffer = await data.toBuffer();
        mimeType = data.mimetype;
        filename = data.filename;
      }
    } catch (e) {
      this.logger.error('Error extracting file from request:', e);
    }

    if (!buffer) {
      throw new BadRequestException('No resume file found');
    }

    if (buffer.length > 10 * 1024 * 1024) {
      throw new BadRequestException('Resume file too large (max 10MB)');
    }

    // Job application autofill — returns {personalInfo, experience, education, skills, resumeUrl}
    return this.aiService.parseResumeForJob(buffer, mimeType, filename);
  }

  @Post('evaluate-user-answer')
  @HttpCode(HttpStatus.OK)
  async evaluateUserAnswer(
    @Body() body: { question: any; userAnswer: string },
  ) {
    const result = await this.aiService.evaluateUserAnswer(
      body.question,
      body.userAnswer,
    );
    return result;
  }

  @Post('generate-course-questions')
  @HttpCode(HttpStatus.OK)
  async generateCourseQuestions(
    @Body()
    body: {
      courseTitle: string;
      courseDescription: string;
      sectionTitle: string;
      videoTitles: string[];
      videoDescriptions?: string[];
      subtitleTexts: string[];
      existingQuestions?: string[];
      customPrompt?: string;
      count?: number;
    },
  ) {
    try {
      if (body.customPrompt && body.customPrompt.trim().length > 0) {
        const questions = await this.aiService.generateCustomCourseQuestions(
          body as any,
        );
        return { questions };
      } else {
        const questions = await this.aiService.generateCourseQuestions(body);
        return { questions };
      }
    } catch (err: any) {
      this.logger.error(
        `[generate-course-questions] Unhandled error: ${err?.message || err}`,
        err?.stack,
      );
      // Re-throw NestJS HTTP exceptions so their status codes are preserved
      if (err?.getStatus) throw err;
      // Return empty questions rather than crashing with a raw 500
      return {
        questions: [],
        error:
          err?.message || 'AI question generation failed. Please try again.',
      };
    }
  }

  @Get('gemini-token')
  async getGeminiToken() {
    try {
      const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      const newSessionExpireTime = new Date(
        Date.now() + 2 * 60 * 1000,
      ).toISOString();

      const token = await this.client.authTokens.create({
        config: {
          uses: 1,
          expireTime: expireTime,
          newSessionExpireTime: newSessionExpireTime,
          httpOptions: {
            apiVersion: 'v1alpha',
          },
        },
      });

      return { token: token.name };
    } catch (error) {
      this.logger.error('Error generating Gemini token:', error);
      throw new UnauthorizedException('Failed to generate token');
    }
  }

  @Get('shadowing/challenge')
  async getShadowingChallenge(@Req() req) {
    try {
      const difficulty = req.query.difficulty || 'medium';
      this.logger.debug(
        `Fetching shadowing challenge... (Difficulty: ${difficulty})`,
      );

      // Use the new high-performance pre-generation logic
      return await this.aiService.getShadowingChallenge(difficulty);
    } catch (error) {
      this.logger.error('Error getting shadowing challenge:', error);
      throw error;
    }
  }

  @Post('shadowing/score')
  async scoreShadowing(
    @Req() req,
    @Body()
    body: { targetText: string; userAudio: string; difficulty?: string },
  ) {
    try {
      const user = req.user;
      const userId = user?.userId || user?.sub || user?._id || user?.id;

      this.logger.debug('Scoring shadowing attempt...');
      const { targetText, userAudio, difficulty = 'medium' } = body;

      // 1. Transcribe user audio
      const audioBuffer = Buffer.from(userAudio, 'base64');
      const transcription = await this.voiceService.speechToText(audioBuffer);
      this.logger.debug(`User said: ${transcription}`);

      // 2. Score using AI
      const result = await this.aiService.scoreShadowing(
        targetText,
        transcription,
      );

      // 3. Save to database
      if (userId) {
        await this.shadowingScoreModel.create({
          userId,
          targetText,
          userText: transcription,
          score: result.score,
          difficulty,
          feedback: result.feedback,
        });
      }

      return {
        ...result,
        transcription, // Return what we heard too
      };
    } catch (error) {
      this.logger.error('Error scoring shadowing:', error);
      throw error;
    }
  }

  @Get('shadowing/history')
  async getShadowingHistory(@Req() req) {
    try {
      const user = req.user;
      const userId = user?.userId || user?.sub || user?._id || user?.id;
      if (!userId) throw new UnauthorizedException('User identity missing');

      const limit = parseInt(req.query.limit as string) || 20;

      const scores = await this.shadowingScoreModel
        .find({ userId })
        .sort({ createdAt: 1 }) // Chronological order for graphs
        .limit(limit)
        .exec();

      return { scores };
    } catch (error) {
      this.logger.error('Error fetching shadowing history:', error);
      throw error;
    }
  }

  @Get('practice/question')
  async getPracticeQuestion(@Req() req) {
    try {
      const topic = req.query.topic || 'General';
      this.logger.debug(`Fetching practice question... (Topic: ${topic})`);

      // Use the new high-performance pre-generation logic
      return await this.aiService.getPracticeChallenge(topic);
    } catch (error) {
      this.logger.error('Error getting practice question:', error);
      throw error;
    }
  }

  @Post('practice/analyze')
  async analyzePracticeResponse(
    @Body() body: { question: string; answer: string; audio?: string },
  ) {
    try {
      this.logger.debug('Analyzing practice response...');
      let answerText = body.answer;

      // If audio provided, transcribe first (for dual input support)
      if (body.audio) {
        const audioBuffer = Buffer.from(body.audio, 'base64');
        const transcription = await this.voiceService.speechToText(audioBuffer);
        if (transcription) {
          answerText = transcription;
        }
      }

      const result = await this.aiService.analyzePracticeResponse(
        body.question,
        answerText,
      );
      return {
        ...result,
        transcription: answerText,
      };
    } catch (error) {
      this.logger.error('Error analyzing practice response:', error);
      throw error;
    }
  }

  @Post('resume/improve')
  async improveResumeText(
    @Body() body: { items: { id: string; text: string }[] },
  ) {
    try {
      this.logger.debug(`Improving ${body.items?.length || 0} resume items...`);
      if (!body.items || !Array.isArray(body.items)) {
        return [];
      }
      const result = await this.aiService.improveResumeItems(body.items);
      return result;
    } catch (error) {
      this.logger.error('Error improving resume text:', error);
      throw error;
    }
  }

  @Post('resume/generate-summary')
  @HttpCode(HttpStatus.OK)
  async generateResumeSummary(@Body() body: { resumeData: any }) {
    try {
      this.logger.debug('Generating resume summary...');
      const summary = await this.aiService.generateResumeSummary(
        body.resumeData,
      );
      return { summary };
    } catch (error) {
      this.logger.error('Error generating resume summary:', error);
      throw error;
    }
  }

  @Post('resume/tailor')
  @HttpCode(HttpStatus.OK)
  async tailorResume(
    @Body() body: { resumeData: any; jobDescription: string },
  ) {
    try {
      this.logger.debug('Tailoring resume to job description...');
      if (!body.resumeData || !body.jobDescription) {
        throw new BadRequestException(
          'resumeData and jobDescription are required',
        );
      }
      const updatedResume = await this.aiService.tailorResumeToJob(
        body.resumeData,
        body.jobDescription,
      );
      return { updatedResume };
    } catch (error) {
      this.logger.error('Error tailoring resume:', error);
      throw error;
    }
  }

  @Post('extract-video-subtitles')
  @HttpCode(HttpStatus.OK)
  async extractVideoSubtitles(@Req() req: any) {
    let buffer: Buffer | undefined;
    let mimeType = 'video/mp4';

    try {
      const data = await req.file();
      if (data) {
        buffer = await data.toBuffer();
        mimeType = data.mimetype || 'video/mp4';
      }
    } catch (e) {
      this.logger.error('Error extracting video file from request:', e);
    }

    if (!buffer) {
      throw new BadRequestException('No video file found in request');
    }

    // Limit to 50MB for frontend consistency
    if (buffer.length > 50 * 1024 * 1024) {
      throw new BadRequestException(
        'Video file too large (max 50MB for subtitle extraction). Please use a shorter promotional video.',
      );
    }

    try {
      const subtitles = await this.aiService.extractVideoSubtitles(
        buffer,
        mimeType,
      );
      return {
        subtitles,
        message:
          subtitles.length > 0
            ? 'Transcription successful'
            : 'No speech detected or video too large for transcription. You can add context manually.',
      };
    } catch (err: any) {
      this.logger.error(
        `[extract-video-subtitles] Error: ${err?.message}`,
        err?.stack,
      );
      return {
        subtitles: '',
        error:
          err?.message ||
          'Failed to extract subtitles. You can still add context manually.',
      };
    }
  }

    @Post('generate-course-metadata')
    @HttpCode(HttpStatus.OK)
    async generateCourseMetadata(@Body() body: { subtitles: string }) {
      if (!body.subtitles || body.subtitles.trim().length < 10) {
        throw new BadRequestException(
          'Subtitles text is required and must be meaningful',
        );
      }

      try {
        const metadata = await this.aiService.generateCourseMetadata(
          body.subtitles,
        );
        return metadata;
      } catch (err: any) {
        this.logger.error(
          `[generate-course-metadata] Error: ${err?.message}`,
          err?.stack,
        );
        if (err?.getStatus) throw err;
        throw new BadRequestException(
          err?.message || 'Failed to generate course metadata',
        );
      }
    }

    @Post('generate-course-details')
    @HttpCode(HttpStatus.OK)
    async generateCourseDetails(@Body() body: { subtitles: string }) {
      if (!body.subtitles || body.subtitles.trim().length < 10) {
        throw new BadRequestException(
          'Subtitles text is required and must be meaningful',
        );
      }

      try {
        const details = await this.aiService.generateCourseDetails(
          body.subtitles,
        );
        return details;
      } catch (err: any) {
        this.logger.error(
          `[generate-course-details] Error: ${err?.message}`,
          err?.stack,
        );
        if (err?.getStatus) throw err;
        throw new BadRequestException(
          err?.message || 'Failed to generate course details',
        );
      }
    }

    @Post('generate-job-details')
    @HttpCode(HttpStatus.OK)
    async generateJobDetails(
      @Req() req,
      @Body() body: { title: string; category?: string },
    ) {
      const user = req.user;
      const userId = user?.userId || user?.sub || user?._id || user?.id;
      if (!userId) throw new UnauthorizedException('User identity missing');
      if (!body.title || body.title.trim().length < 3) {
        throw new BadRequestException('Job title must be at least 3 characters');
      }

      try {
        const details = await this.aiService.generateJobDetails(
          userId,
          body.title,
          body.category,
        );
        return details;
      } catch (err: any) {
        this.logger.error(
          `[generate-job-details] Error: ${err?.message}`,
          err?.stack,
        );
        if (err?.getStatus) throw err;
        throw new BadRequestException(
          err?.message || 'Failed to generate job details',
        );
      }
    }

    @Post('validate-url')
    @HttpCode(HttpStatus.OK)
    async validateUrl(
      @Req() req,
      @Body() body: { url: string },
    ) {
      const user = req.user;
      const userId = user?.userId || user?.sub || user?._id || user?.id;
      if (!userId) throw new UnauthorizedException('User identity missing');

      if (!body.url || body.url.trim().length < 5) {
        throw new BadRequestException('URL must be at least 5 characters');
      }

      try {
        return await this.aiService.validateUrl(body.url);
      } catch (err: any) {
        this.logger.error(`[validate-url] Error: ${err?.message}`, err?.stack);
        return { safe: false, reason: 'URL validation failed. Please try again.' };
      }
    }

    @Post('course-autofill')
    @HttpCode(HttpStatus.OK)
    async courseAutofill(
      @Req() req,
      @Body()
    body: { muxAssetId?: string; playbackId?: string; courseId?: string; contextText?: string },
    ) {
      const user = req.user;
      const userId = user?.userId || user?.sub || user?._id || user?.id;
      if (!userId) throw new UnauthorizedException('User identity missing');

      if (!body.muxAssetId && !body.contextText) {
        throw new BadRequestException('muxAssetId or contextText is required');
      }

      try {
        return await this.aiService.generateCourseAutofill(
          userId,
          body.muxAssetId,
          body.playbackId,
          body.courseId,
          body.contextText,
        );
      } catch (err: any) {
        this.logger.error(`[course-autofill] Error: ${err?.message}`, err?.stack);
        throw new BadRequestException(
          err?.message || 'Failed to autofill course form from video',
        );
      }
    }
  }
