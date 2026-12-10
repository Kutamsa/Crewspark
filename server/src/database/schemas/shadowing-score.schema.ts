import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ShadowingScoreDocument = ShadowingScore & Document;

@Schema({ timestamps: true })
export class ShadowingScore {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: string;

  @Prop({ required: true })
  targetText: string;

  @Prop({ required: true })
  userText: string;

  @Prop({ required: true })
  score: number;

  @Prop({ required: true, enum: ['easy', 'medium', 'hard'] })
  difficulty: string;

  @Prop()
  feedback: string;
}

export const ShadowingScoreSchema =
  SchemaFactory.createForClass(ShadowingScore);
