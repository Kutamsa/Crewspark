import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type VideoTranscriptDocument = VideoTranscript & Document;

@Schema({ timestamps: true })
export class VideoTranscript {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: string;

  @Prop({ required: true, unique: true })
  muxAssetId: string;

  @Prop()
  muxPlaybackId?: string;

  @Prop({ required: true })
  transcript: string;

  @Prop({ type: Types.ObjectId, ref: 'Course' })
  courseId?: string;
}

export const VideoTranscriptSchema =
  SchemaFactory.createForClass(VideoTranscript);
