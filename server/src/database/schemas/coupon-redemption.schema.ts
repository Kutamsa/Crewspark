import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type CouponRedemptionDocument = CouponRedemption & Document;

@Schema({ timestamps: { createdAt: 'usedAt', updatedAt: false } })
export class CouponRedemption {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Coupon', required: true })
  couponId: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  userId: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Order' }) // Assuming Order schema exists or will exist
  orderId: string;

  @Prop({ default: Date.now })
  usedAt: Date;
}

export const CouponRedemptionSchema =
  SchemaFactory.createForClass(CouponRedemption);
