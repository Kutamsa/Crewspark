import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PracticeChallengeDocument = PracticeChallenge & Document;

@Schema({ timestamps: true })
export class PracticeChallenge {
  @Prop({ required: true })
  question: string;

  @Prop({ required: true })
  audio: string; // Base64 audio string

  @Prop({ default: 'General', index: true })
  topic: string;

  @Prop({ default: true })
  isActive: boolean;
}

export const PracticeChallengeSchema =
  SchemaFactory.createForClass(PracticeChallenge);
PracticeChallengeSchema.index({ topic: 1, isActive: 1 });
