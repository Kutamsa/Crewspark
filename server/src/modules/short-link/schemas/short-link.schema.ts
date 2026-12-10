import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ShortLinkDocument = ShortLink & Document;

@Schema({ timestamps: true })
export class ShortLink {
  @Prop({ required: true, unique: true, index: true })
  code: string;

  @Prop({ required: true })
  originalUrl: string;

  @Prop({ default: 0 })
  visits: number;
}

export const ShortLinkSchema = SchemaFactory.createForClass(ShortLink);
