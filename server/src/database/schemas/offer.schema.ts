import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type OfferDocument = Offer & Document;

@Schema({ timestamps: true })
export class Offer {
  @Prop({ required: true })
  name: string;

  @Prop()
  description: string;

  @Prop({ required: true })
  targetPage: string; // e.g. '/dashboard/courses'

  @Prop({
    required: true,
    enum: ['COURSE_MEMBERSHIP', 'GENERAL'],
    default: 'COURSE_MEMBERSHIP',
  })
  type: string;

  @Prop({ default: 1 })
  offerPrice: number; // e.g. 1 rupee

  @Prop({ default: 'ALL', enum: ['ALL', 'FILTERED'] })
  applicableTo: string;

  @Prop({ type: [{ type: MongooseSchema.Types.ObjectId, ref: 'Course' }] })
  courseFilters: string[];

  @Prop({ type: Number, default: null })
  maxStudents: number | null;

  @Prop({ default: 0 })
  claimedCount: number;

  @Prop({ type: Date, default: null })
  expiryDate: Date | null;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', default: null })
  createdBy: string | null;
}

export const OfferSchema = SchemaFactory.createForClass(Offer);
