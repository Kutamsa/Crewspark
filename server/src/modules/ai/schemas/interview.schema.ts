/**
 * @module ai/schemas/interview.schema
 * @description LIVE AGENT schema — used exclusively by the AI live-agent feature (AiService, AiModule).
 *
 * DO NOT use this schema in the dedicated interview module.
 * The AI interview module (session-based, WebSocket-driven) uses:
 *   src/modules/interview/schemas/session.schema.ts  →  InterviewSession / InterviewSessionDocument
 *
 * Having two schemas is intentional: live-agent conversations are turn-based FSM sessions,
 * whereas the interview module is question-driven with structured feedback.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type InterviewDocument = Interview & Document;

@Schema()
export class InterviewTurn {
  @Prop({ default: () => new Date() })
  timestamp: Date;

  @Prop({ required: true })
  role: 'user' | 'ai';

  @Prop({ required: true })
  type: 'question' | 'answer';

  @Prop()
  content: string; // Text content

  @Prop()
  audioUrl?: string; // Optional audio URL if applicable

  @Prop()
  feedback?: string; // AI feedback on this specific turn
}

export const InterviewTurnSchema = SchemaFactory.createForClass(InterviewTurn);

@Schema({ timestamps: true })
export class Interview {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  role: string; // e.g., "Frontend Developer"

  @Prop()
  experience?: string;

  @Prop({
    required: true,
    enum: ['active', 'completed', 'abandoned'],
    default: 'active',
  })
  status: string;

  @Prop({ type: [InterviewTurnSchema], default: [] })
  turns: InterviewTurn[];

  // New Fine-Grained FSM State
  @Prop({ required: true, default: 'DISCOVERY' })
  state: string;

  @Prop({
    required: true,
    enum: ['discovery', 'confirmation', 'interview', 'completed'],
    default: 'discovery',
  })
  phase: string;

  @Prop({
    required: true,
    enum: ['direct', 'resume', 'practice', 'b2b'],
    default: 'direct',
  })
  mode: string;

  @Prop({ default: false })
  resultGenerated: boolean;

  @Prop({ type: Object, default: {} })
  profile?: {
    stack?: string;
    level?: string;
    type?: string;
    focus?: string;
  };

  @Prop({ type: Object })
  metadata?: Record<string, any>; // For extra context like resume analysis ID, etc.
}

export const InterviewSchema = SchemaFactory.createForClass(Interview);
