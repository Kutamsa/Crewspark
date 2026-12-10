import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type FeedbackDocument = Feedback & Document;

@Schema({ timestamps: true })
export class Feedback {
  @Prop({ type: Types.ObjectId, ref: 'InterviewSession', required: true })
  sessionId: Types.ObjectId;

  @Prop({ required: true })
  overallScore: number;

  @Prop({ required: true })
  technicalScore: number;

  @Prop({ required: true })
  communicationScore: number;

  @Prop({ type: [String] })
  strengths: string[];

  @Prop({ type: [String] })
  improvements: string[];

  @Prop({ type: Array })
  detailedAnalysis: Array<{
    question: string;
    topic?: string;
    userAnswer: string;
    score: number;
    feedback: string;
    detailedAnswer: string;
  }>;

  @Prop({ type: [String] })
  recommendations: string[];
}

export const FeedbackSchema = SchemaFactory.createForClass(Feedback);
