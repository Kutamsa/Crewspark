import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

export enum CallType {
  VOICE = 'voice',
  VIDEO = 'video',
  DM = 'dm',
  GROUP = 'group',
  MEET = 'meet',
}

export enum CallStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  ENDED = 'ended',
}

@Schema({ timestamps: true })
export class Call extends Document {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Conversation',
    index: true,
  })
  conversationId?: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  startedBy?: Types.ObjectId;

  // alias for startedBy used in new livekit flow
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  createdBy?: Types.ObjectId;

  @Prop({ type: String, enum: CallType })
  type: CallType;

  @Prop({ type: String, enum: CallStatus })
  status: CallStatus;

  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'User', default: [] })
  participants: Types.ObjectId[];

  // LiveKit specific
  @Prop({ type: String, index: true })
  roomName?: string;

  @Prop()
  startedAt?: Date;

  @Prop()
  endedAt?: Date;
}

export const CallSchema = SchemaFactory.createForClass(Call);
