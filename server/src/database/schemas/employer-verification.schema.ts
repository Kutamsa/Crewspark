import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type EmployerVerificationDocument = EmployerVerification & Document;

@Schema({ timestamps: true })
export class EmployerVerification {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  companyName: string;

  @Prop({ required: true })
  companyRole: string;

  @Prop()
  companyWebsite?: string;

  @Prop({ required: true })
  documentUrl: string;

  @Prop({
    type: String,
    enum: ['NONE', 'PENDING', 'VERIFIED', 'REJECTED'],
    default: 'PENDING',
  })
  status: string;

  @Prop()
  notes?: string;

  @Prop()
  reviewedAt?: Date;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  reviewedBy?: Types.ObjectId;

  @Prop()
  verificationExpiresAt?: Date;

  @Prop({ default: Date.now })
  submittedAt: Date;
}

export const EmployerVerificationSchema =
  SchemaFactory.createForClass(EmployerVerification);
