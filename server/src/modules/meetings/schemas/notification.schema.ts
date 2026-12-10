import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

export enum NotificationType {
  MEETING_SCHEDULED = 'meeting_scheduled',
  MEETING_UPDATED = 'meeting_updated',
  MEETING_CANCELLED = 'meeting_cancelled',
  MEETING_STARTED = 'meeting_started',
}

@Schema({ timestamps: true })
export class MeetingNotification extends Document {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({ type: String, enum: NotificationType, required: true })
  type: NotificationType;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  message: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  meta: Record<string, any>;

  @Prop({ default: false })
  isRead: boolean;
}

export const MeetingNotificationSchema = SchemaFactory.createForClass(MeetingNotification);
MeetingNotificationSchema.index({ userId: 1, createdAt: -1 });
