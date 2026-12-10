import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

@Schema({ timestamps: true })
export class Banner extends Document {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  subtitle: string;

  @Prop({ required: true })
  image: string;

  @Prop({ default: '#' })
  link: string;

  @Prop({ default: 'Learn More' })
  buttonText: string;

  @Prop({ default: 'left', enum: ['left', 'center', 'right'] })
  alignment: string;

  @Prop({ default: 1 })
  imageScale: number;

  @Prop({ type: { x: Number, y: Number }, default: { x: 50, y: 50 } })
  imagePosition: { x: number; y: number };

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: 0 })
  order: number;

  @Prop({ default: 'BANNER', enum: ['BANNER', 'POPUP'] })
  adType: string;

  @Prop({ default: '/dashboard/courses' })
  targetPage: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Offer', default: null })
  linkedOffer: string | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', default: null })
  createdBy: string | null;
}

export const BannerSchema = SchemaFactory.createForClass(Banner);
