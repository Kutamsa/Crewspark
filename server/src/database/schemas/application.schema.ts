import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ApplicationDocument = Application & Document;

@Schema({ timestamps: true })
export class Application {
  @Prop({ type: Types.ObjectId, ref: 'Job', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({
    type: String,
    enum: [
      'applied',
      'reviewing',
      'shortlisted',
      'interview',
      'offer',
      'hired',
      'rejected',
    ],
    default: 'applied',
  })
  status: string;

  @Prop({ type: String })
  resumeUrl: string; // Snapshot of resume at time of application

  @Prop({ type: [String] })
  skillsSnapshot: string[]; // Snapshot of skills at time of application

  @Prop({ type: String })
  coverLetter?: string;

  @Prop({ type: [Object] })
  experienceSnapshot: any[];

  @Prop({ type: [Object] })
  educationSnapshot: any[];

  @Prop({ type: [Object] })
  screeningAnswers: {
    questionId: number;
    question: string;
    answer: string;
  }[];

  @Prop({ type: Object })
  personalInfoSnapshot: {
    fullName: string;
    email: string;
    phone: string;
  };

  @Prop({ type: Object })
  feedback?: {
    interviewer?: string;
    notes?: string;
    score?: number;
  };

  @Prop({ type: Boolean, default: false })
  applicationViewed: boolean;

  @Prop({ type: Date })
  applicationViewedAt?: Date;

  @Prop({ type: Boolean, default: false })
  resumeViewed: boolean;

  @Prop({ type: Number, default: 0 })
  resumeViewCount: number;

  @Prop({ type: Date })
  resumeViewedAt?: Date;

  @Prop({ type: Boolean, default: false })
  emailOpened: boolean;

  @Prop({ type: Number, default: 0 })
  emailOpenCount: number;

  @Prop({ type: Date })
  emailOpenedAt?: Date;

  @Prop({ type: Boolean, default: false })
  resumeLinkClicked: boolean;

  @Prop({ type: String, default: '' })
  remarks: string;

  @Prop({ type: Boolean, default: false })
  onHold: boolean;

  @Prop({ type: Date })
  onHoldAt?: Date;

  @Prop({ type: [{ status: String, changedAt: Date, changedBy: { type: Types.ObjectId, ref: 'User' } }] })
  statusHistory: { status: string; changedAt: Date; changedBy: Types.ObjectId }[];
}

export const ApplicationSchema = SchemaFactory.createForClass(Application);
// Ensure a candidate can only apply once to a specific job
ApplicationSchema.index({ jobId: 1, candidateId: 1 }, { unique: true });
