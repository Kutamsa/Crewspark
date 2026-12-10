import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type CourseDocument = Course & Document;

@Schema()
class Attachment {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  url: string;

  @Prop({ required: true })
  type: string;

  @Prop({ default: true })
  isDownloadable: boolean;
}

const AttachmentSchema = SchemaFactory.createForClass(Attachment);

@Schema()
class ExamQuestion {
  @Prop({ required: true, enum: ['MCQ', 'Descriptive', 'Coding'] })
  type: string;

  @Prop({ required: true })
  text: string;

  @Prop({ type: [String], default: [] })
  options: string[]; // For MCQ

  @Prop()
  correctOption: number; // For MCQ

  @Prop()
  fixedAnswer: string; // For Coding

  @Prop()
  solutionDescription?: string;

  @Prop({ type: [String], default: [] })
  allowedLanguages?: string[];
}

const ExamQuestionSchema = SchemaFactory.createForClass(ExamQuestion);

@Schema()
class Lecture {
  @Prop({ required: true })
  title: string;

  @Prop()
  description?: string;

  @Prop()
  video?: string; // legacy Cloudinary MP4

  @Prop()
  muxAssetId?: string;

  @Prop()
  muxPlaybackId?: string;

  @Prop({ default: 'mux' })
  storageType: 'mux' | 'authenticated';

  @Prop({ default: 'ready' })
  status: string;

  @Prop()
  coverImage?: string;

  @Prop({ default: false })
  freePreview: boolean;

  @Prop({ default: 0 })
  duration: number; // Duration in seconds

  @Prop({ type: [AttachmentSchema], default: [] })
  attachments: Attachment[];

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  contentBlocks: any[];

  @Prop({ default: false })
  hasExam: boolean;

  @Prop({ type: [ExamQuestionSchema], default: [] })
  examQuestions: ExamQuestion[];
}

const LectureSchema = SchemaFactory.createForClass(Lecture);

@Schema()
class CurriculumSection {
  @Prop({ required: true })
  title: string;

  @Prop({ type: [LectureSchema], default: [] })
  lectures: Lecture[];

  @Prop({ default: false })
  hasExam: boolean;

  @Prop({ type: [ExamQuestionSchema], default: [] })
  examQuestions: ExamQuestion[];
}

const CurriculumSectionSchema = SchemaFactory.createForClass(CurriculumSection);

@Schema({
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
})
export class Course {
  @Prop({ required: true })
  title: string;

  @Prop()
  subtitle: string;

  @Prop({ required: true })
  category: string;

  @Prop({ required: true })
  level: string;

  @Prop({ required: true })
  language: string;

  @Prop({ required: true })
  description: string;

  @Prop({ default: 'USD' })
  currency: string;

  @Prop({ required: true })
  originalPrice: number;

  @Prop()
  discountedPrice?: number;

  @Prop({ default: 0 })
  articleCount: number;

  @Prop({ default: 0 })
  downloadableResources: number;

  @Prop()
  thumbnail?: string;

  @Prop()
  video?: string; // legacy Cloudinary MP4

  @Prop()
  muxAssetId?: string;

  @Prop()
  muxPlaybackId?: string;

  @Prop({ default: 'mux' })
  storageType: 'mux' | 'authenticated';

  @Prop()
  bundleDiscount?: string;

  @Prop()
  discountStart?: Date;

  @Prop()
  discountEnd?: Date;

  @Prop()
  bundleStartDate?: Date;

  @Prop()
  bundleEndDate?: Date;

  @Prop({ type: [CurriculumSectionSchema], default: [] })
  curriculum: CurriculumSection[];

  @Prop({ default: true })
  hasFinalExam: boolean;

  @Prop({ type: [ExamQuestionSchema], default: [] })
  finalExamQuestions: ExamQuestion[];

  @Prop([String])
  learningPoints: string[];

  @Prop([String])
  requirements: string[];

  @Prop([String])
  courseIncludes: string[];

  @Prop([String])
  tags: string[];

  @Prop({ type: [{ type: MongooseSchema.Types.ObjectId, ref: 'Course' }] })
  bundleCourses: MongooseSchema.Types.ObjectId[];

  @Prop({ default: false })
  isBundleEnabled: boolean;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  instructor: MongooseSchema.Types.ObjectId;

  @Prop({
    default: 'DRAFT',
    enum: ['DRAFT', 'UNDER_REVIEW', 'PUBLISHED', 'REJECTED'],
  })
  status: string;

  @Prop({ default: 0 })
  rating: number;

  @Prop({ default: 0 })
  numReviews: number;

  @Prop({ default: 0 })
  studentCount: number;

  @Prop()
  duration: string; // Total course duration (e.g. "33 hours" or "10h 30m")
}

export const CourseSchema = SchemaFactory.createForClass(Course);
CourseSchema.index({ status: 1 });
CourseSchema.index({ category: 1 });
CourseSchema.index({ status: 1, category: 1 });
CourseSchema.index({ instructor: 1, status: 1 });
CourseSchema.index({ studentCount: -1 });
CourseSchema.index({ rating: -1 });
CourseSchema.index({ createdAt: -1 });
CourseSchema.index(
  { title: 'text', subtitle: 'text', description: 'text' },
  {
    weights: { title: 10, subtitle: 5, description: 1 },
    name: 'CourseTextIndex',
  },
);
