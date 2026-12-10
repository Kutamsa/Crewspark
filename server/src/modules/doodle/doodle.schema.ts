import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ _id: false })
export class StrokePoint {
  @Prop({ required: true })
  x: number;

  @Prop({ required: true })
  y: number;

  @Prop()
  pressure?: number;
}

export const StrokePointSchema = SchemaFactory.createForClass(StrokePoint);

@Schema({ _id: false })
export class DoodleStroke {
  @Prop({ required: true })
  strokeId: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ type: [StrokePointSchema], default: [] })
  points: StrokePoint[];

  @Prop({ required: true, default: '#000000' })
  color: string;

  @Prop({ required: true, default: 4 })
  width: number;

  @Prop({ type: String, enum: ['pen', 'eraser'], default: 'pen' })
  tool: 'pen' | 'eraser';

  @Prop({ default: true })
  glow: boolean;

  @Prop({ default: Date.now })
  timestamp: Date;
}

export const DoodleStrokeSchema = SchemaFactory.createForClass(DoodleStroke);

@Schema({ timestamps: true })
export class DoodleCanvas extends Document {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Message', required: true })
  messageId: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Conversation',
    required: true,
    index: true,
  })
  conversationId: Types.ObjectId;

  @Prop({ type: [DoodleStrokeSchema], default: [] })
  strokes: DoodleStroke[];

  @Prop({ default: 400 })
  canvasWidth: number;

  @Prop({ default: 300 })
  canvasHeight: number;

  /** Track which users have contributed strokes */
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'User', default: [] })
  contributors: Types.ObjectId[];
}

export const DoodleCanvasSchema = SchemaFactory.createForClass(DoodleCanvas);
DoodleCanvasSchema.index({ messageId: 1 }, { unique: true });
