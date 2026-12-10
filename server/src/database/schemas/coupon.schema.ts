import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type CouponDocument = Coupon & Document;

@Schema({ timestamps: true })
export class Coupon {
  @Prop({ required: true, unique: true, uppercase: true, trim: true })
  code: string;

  @Prop({ required: true, enum: ['PERCENTAGE', 'FLAT'] })
  type: string;

  @Prop({ required: true, min: 0 })
  value: number;

  @Prop({ min: 0 })
  maxDiscount: number; // For percentage based coupons

  @Prop({ default: 0, min: 0 })
  minOrderAmount: number;

  @Prop({ required: true })
  startAt: Date;

  @Prop()
  endAt: Date;

  @Prop({ default: null })
  usageLimit: number; // Global limit, null = infinite

  @Prop({ default: 0 })
  usedCount: number;

  @Prop({ default: 1 })
  perUserLimit: number;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: 'Course' }],
    default: [],
  })
  applicableCourses: string[]; // If empty, applies to all

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  createdBy: string;

  @Prop({ default: false })
  isDeleted: boolean;
}

export const CouponSchema = SchemaFactory.createForClass(Coupon);
