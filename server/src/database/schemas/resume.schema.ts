import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { User } from './user.schema.js';

export type ResumeDocument = HydratedDocument<Resume>;

@Schema({ timestamps: true })
export class Resume {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, unique: true })
  slug: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  userId: User;

  @Prop({ required: true, default: false })
  isPublic: boolean;

  @Prop({ required: true, default: false })
  isLocked: boolean;

  @Prop()
  thumbnailUrl?: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  data: any;
}

export const ResumeSchema = SchemaFactory.createForClass(Resume);
