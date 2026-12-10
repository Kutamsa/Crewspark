import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type JobReportDocument = JobReport & Document;

@Schema({ timestamps: true })
export class JobReport {
  @Prop({ type: Types.ObjectId, ref: 'Job', required: true, index: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  reporterId: Types.ObjectId;

  @Prop({ required: true })
  reason: string;

  @Prop()
  details?: string;

  @Prop({
    type: String,
    enum: ['pending', 'reviewed', 'dismissed'],
    default: 'pending',
  })
  status: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  reviewedBy?: Types.ObjectId;
}

export const JobReportSchema = SchemaFactory.createForClass(JobReport);
JobReportSchema.index({ jobId: 1, reporterId: 1 }, { unique: true });
