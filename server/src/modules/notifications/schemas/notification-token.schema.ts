import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type NotificationTokenDocument = NotificationToken & Document;

@Schema({ timestamps: true, collection: 'notification_tokens' })
export class NotificationToken {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  token: string;

  @Prop({ required: true, enum: ['web', 'android', 'ios'], default: 'web' })
  device: string;

  @Prop({ default: 'unknown' })
  browser: string;

  @Prop({ default: true })
  isActive: boolean;
}

export const NotificationTokenSchema =
  SchemaFactory.createForClass(NotificationToken);

// Compound unique index to prevent duplicate tokens per user
NotificationTokenSchema.index({ userId: 1, token: 1 }, { unique: true });
// Index for fast token lookup during cleanup
NotificationTokenSchema.index({ token: 1 });
