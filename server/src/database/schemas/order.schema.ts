import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type OrderDocument = Order & Document;

export enum OrderStatus {
  PENDING = 'pending',
  PAID = 'paid',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  AWAITING_PAYMENT = 'awaiting_payment', // For manual/offline payments
}

export enum PaymentMethod {
  RAZORPAY = 'razorpay',
  MANUAL = 'manual',
}

@Schema()
export class OrderItem {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Course', required: true })
  courseId: MongooseSchema.Types.ObjectId;

  @Prop({ required: true })
  price: number;

  @Prop({ required: true })
  title: string;
}
const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

@Schema({ timestamps: true })
export class Order {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  userId: MongooseSchema.Types.ObjectId;

  @Prop({ type: [OrderItemSchema], required: true })
  items: OrderItem[];

  @Prop({ required: true })
  amount: number;

  @Prop({ required: true, default: 'USD' })
  currency: string;

  @Prop({ enum: OrderStatus, default: OrderStatus.PENDING })
  status: string;

  @Prop({
    required: true,
    enum: PaymentMethod,
    default: PaymentMethod.RAZORPAY,
  })
  paymentMethod: string;

  @Prop()
  paymentIntentId?: string;

  @Prop({ type: Object })
  metadata?: Record<string, any>;

  @Prop()
  refundId?: string;

  // For manual payments
  @Prop()
  manualPaymentReference?: string;

  @Prop()
  couponCode?: string;

  @Prop()
  discountAmount?: number;

  @Prop({ type: Object })
  billingDetails?: {
    fullName: string;
    email: string;
    phone: string;
    city: string;
    state: string;
    pinCode: string;
  };
}

export const OrderSchema = SchemaFactory.createForClass(Order);
