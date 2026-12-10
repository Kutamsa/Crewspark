import { Injectable, Logger } from '@nestjs/common';
import { AiService } from '../ai/ai.service.js';
import { VoiceService } from '../voice/voice.service.js';
import { InjectModel } from '@nestjs/mongoose';
import { User, UserDocument } from '../../database/schemas/user.schema.js';
import { Model } from 'mongoose';

@Injectable()
export class CommunicationService {
  private readonly logger = new Logger(CommunicationService.name);

  constructor(
    private aiService: AiService,
    private voiceService: VoiceService,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
  ) {}

  async correctSentence(
    text: string,
    userId: string,
    tone: string = 'Professional',
  ) {
    console.log(
      `communication service  : recived text: ${text}, tone: ${tone}`,
    );
    try {
      // Get correction from AI
      const correction = await this.aiService.correctSentence(text, tone);

      // Generate audio for the corrected sentence
      const audioBuffer = await this.voiceService.textToSpeech(
        correction.corrected,
        'male',
      );
      const audioBase64 = audioBuffer.toString('base64');
      console.log(
        `communication service  : sending response: ${correction.corrected}`,
      );
      return {
        original: text,
        ...correction, // corrected, explanation
        audio: audioBase64,
      };
    } catch (error) {
      this.logger.error(`Error correcting sentence for user ${userId}:`, error);
      throw error;
    }
  }

  async updateProgress(
    userId: string,
    assessment: { level?: number; xp?: number; mistakes?: string[] },
  ) {
    try {
      const update: any = {};
      if (assessment.level)
        update['communicationProgress.level'] = assessment.level;
      if (assessment.xp) update['communicationProgress.xp'] = assessment.xp;
      if (assessment.mistakes && assessment.mistakes.length > 0) {
        // Push new mistakes, maybe limit array size if needed
        update['communicationProgress.mistakes'] = assessment.mistakes;
      }

      await this.userModel.findByIdAndUpdate(userId, { $set: update });
    } catch (error) {
      this.logger.error(`Error updating progress for user ${userId}:`, error);
    }
  }
}
