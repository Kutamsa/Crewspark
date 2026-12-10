import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

export enum MeetingStatus {
  SCHEDULED = 'scheduled',
  ONGOING = 'ongoing',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Schema({ timestamps: true })
export class Meeting extends Document {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ type: String })
  description?: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  hostId: Types.ObjectId;

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: 'User' }],
    default: [],
  })
  participants: Types.ObjectId[];

  @Prop({ required: true })
  startTime: Date;

  @Prop({ required: true })
  endTime: Date;

  @Prop({ required: true, unique: true })
  roomId: string;

  @Prop({ required: true })
  meetingLink: string;

  @Prop({ type: String, enum: MeetingStatus, default: MeetingStatus.SCHEDULED })
  status: MeetingStatus;
}

export const MeetingSchema = SchemaFactory.createForClass(Meeting);
MeetingSchema.index({ hostId: 1 });
MeetingSchema.index({ participants: 1 });
MeetingSchema.index({ startTime: 1 });
