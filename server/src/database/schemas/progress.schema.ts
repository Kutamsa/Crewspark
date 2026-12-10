import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ProgressDocument = Progress & Document;

@Schema({ timestamps: true })
export class Progress {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Course', required: true, index: true })
  courseId: Types.ObjectId;

  @Prop({ type: [String], default: [] })
  completedLectures: string[];

  @Prop({ default: 0 })
  percentComplete: number;

  @Prop({ type: String })
  lastAccessedLectureId: string;

  @Prop({ type: [String], default: [] })
  completedExams: string[];

  @Prop({ type: Boolean, default: false })
  isFinalExamPassed: boolean;

  @Prop({ type: Number })
  finalExamScore: number;

  @Prop({ type: Object, default: {} })
  videoWatchTimes: Record<string, number>;
}

export const ProgressSchema = SchemaFactory.createForClass(Progress);

// Ensure unique progress per user per course
ProgressSchema.index({ userId: 1, courseId: 1 }, { unique: true });
