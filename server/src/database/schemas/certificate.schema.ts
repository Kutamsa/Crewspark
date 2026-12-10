import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CertificateDocument = Certificate & Document;

@Schema({ timestamps: true })
export class Certificate {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Course', required: true, index: true })
  courseId: Types.ObjectId;

  @Prop({ type: String, unique: true, required: true, index: true })
  certificateId: string; // e.g., CERT-2024-ABC12345

  @Prop({ type: Date, default: Date.now })
  issueDate: Date;

  @Prop({ type: String, required: true })
  userName: string; // Snapshot of user name at issue time

  @Prop({ type: String, required: true })
  courseTitle: string; // Snapshot of course title at issue time

  @Prop({ type: String })
  verificationUrl: string;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;
}

export const CertificateSchema = SchemaFactory.createForClass(Certificate);

// Ensure unique certificate per user per course
CertificateSchema.index({ userId: 1, courseId: 1 }, { unique: true });
