import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type RecruiterApplicationDocument = RecruiterApplication & Document;

@Schema({ timestamps: true })
export class RecruiterApplication {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
    index: true,
  })
  status: string;

  @Prop({ default: Date.now })
  submittedAt: Date;

  @Prop()
  reviewedAt?: Date;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  reviewedBy?: Types.ObjectId;

  @Prop()
  rejectionReason?: string;

  @Prop()
  reapplyAllowedAfter?: Date;

  // Form Data
  @Prop({ required: true })
  fullName: string;

  @Prop({ required: true })
  jobTitle: string;

  @Prop({ required: true })
  company: string;

  @Prop({ required: true })
  companyWebsite: string;

  @Prop({ required: true })
  linkedinUrl: string;

  @Prop({ required: true })
  yearsExperience: string;

  @Prop({ required: true })
  recruiterType: string;

  @Prop({ type: [String], required: true })
  industries: string[];

  @Prop({ required: true })
  hiresLastYear: string;

  @Prop({ required: true })
  hiringProcessDescription: string;

  @Prop({ required: true })
  documentUrl: string;

  @Prop()
  gstOrRegNumber?: string;

  // AI Analysis
  @Prop()
  aiScore?: number; // 0-100

  @Prop()
  aiSummary?: string;

  @Prop({ type: [String], default: [] })
  aiFlags: string[];

  @Prop()
  aiCheckedAt?: Date;

  // Admin notes (not sent to user)
  @Prop()
  adminNotes?: string;
}

export const RecruiterApplicationSchema =
  SchemaFactory.createForClass(RecruiterApplication);
