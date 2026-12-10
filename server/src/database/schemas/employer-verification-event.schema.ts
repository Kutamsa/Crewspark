import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type EmployerVerificationEventDocument = EmployerVerificationEvent &
  Document;

@Schema({ timestamps: true })
export class EmployerVerificationEvent {
  @Prop({ type: Types.ObjectId, ref: 'EmployerVerification', required: true })
  verificationId: Types.ObjectId;

  @Prop({ required: true })
  action: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  actorId?: Types.ObjectId; // E.g., The employer submitting or the admin reviewing

  @Prop()
  notes?: string;
}

export const EmployerVerificationEventSchema = SchemaFactory.createForClass(
  EmployerVerificationEvent,
);
