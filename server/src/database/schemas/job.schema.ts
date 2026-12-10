import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type JobDocument = Job & Document;

@Schema({ timestamps: true })
export class Job {
  @Prop()
  title: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  employer: Types.ObjectId;

  @Prop()
  company: string;

  @Prop()
  industry: string;

  @Prop()
  companyWebsite: string;

  @Prop()
  aboutCompany: string;

  @Prop()
  companyLogo: string;

  @Prop()
  location: string;

  @Prop()
  category: string;

  @Prop({
    enum: [
      'Full-time',
      'Part-time',
      'Contract',
      'Remote',
      'Freelance',
      'Internship',
    ],
    default: 'Full-time',
  })
  type: string;

  @Prop({
    enum: ['Remote', 'On-site', 'Hybrid', 'Remote Friendly'],
    default: 'Remote Friendly',
  })
  workMode: string;

  @Prop({ type: Number })
  salaryMin: number;

  @Prop({ type: Number })
  salaryMax: number;

  @Prop()
  description: string;

  @Prop()
  responsibilities: string;

  @Prop()
  qualifications: string;

  @Prop({ type: [String] })
  skills: string[];

  @Prop()
  experienceLevel: string;

  @Prop()
  education: string;

  @Prop({ default: false })
  portfolioRequired: boolean;

  @Prop({ enum: ['internal', 'external'], default: 'internal' })
  applicationMethod: string;

  @Prop()
  externalUrl: string;

  @Prop({
    type: [
      {
        id: Number,
        text: String,
        type: { type: String },
        required: { type: Boolean },
      },
    ],
    _id: false,
  })
  screeningQuestions: any[];

  @Prop({
    type: [String],
    default: ['Applied', 'Phone Screening', 'Technical Assessment'],
  })
  hiringStages: string[];

  @Prop({
    enum: ['active', 'closed', 'draft', 'paused', 'archived'],
    default: 'active',
  })
  status: string;

  @Prop({ default: 0 })
  views: number;

  @Prop({ default: 0 })
  clicks: number;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  recruiterId?: Types.ObjectId;

  @Prop({ enum: ['onsite', 'remote', 'hybrid'] })
  locationType?: string;

  @Prop({
    enum: ['full-time', 'part-time', 'contract', 'internship', 'freelance'],
  })
  employmentType?: string;

  @Prop({ default: 'INR' })
  salaryCurrency?: string;

  @Prop({ enum: ['visible', 'hidden'], default: 'visible' })
  salaryVisibility?: string;

  @Prop({ type: [String], default: [] })
  niceToHave?: string[];

  @Prop()
  applicationDeadline?: Date;

  @Prop()
  externalApplicationUrl?: string;

  @Prop({ default: 0 })
  viewsCount?: number;

  @Prop({ default: 0 })
  applicantsCount?: number;
}

export const JobSchema = SchemaFactory.createForClass(Job);
