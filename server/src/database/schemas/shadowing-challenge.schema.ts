import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ShadowingChallengeDocument = ShadowingChallenge & Document;

@Schema({ timestamps: true })
export class ShadowingChallenge {
  @Prop({ required: true })
  text: string;

  @Prop({ required: true })
  audio: string; // Base64 audio string

  @Prop({ required: true, enum: ['easy', 'medium', 'hard'], index: true })
  difficulty: string;

  @Prop({ default: true })
  isActive: boolean;
}

export const ShadowingChallengeSchema =
  SchemaFactory.createForClass(ShadowingChallenge);
// Add a random sampling index if needed, or just use $sample in mongo
ShadowingChallengeSchema.index({ difficulty: 1, isActive: 1 });
