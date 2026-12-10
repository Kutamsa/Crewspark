import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

@Schema({ timestamps: true })
export class Post extends Document {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  authorId: string;

  @Prop([
    {
      type: { type: String, enum: ['image', 'video', 'pdf'], required: true },
      url: { type: String, required: true },
      thumbnail: { type: String },
      aspectRatio: { type: String },
      duration: { type: Number },
      crop: {
        x: Number,
        y: Number,
        zoom: Number,
      },
      muxAssetId: { type: String },
      muxPlaybackId: { type: String },
      filter: { type: String },
      videoSettings: {
        trimStart: Number,
        trimEnd: Number,
        muted: Boolean,
        coverFrame: Number,
      },
      status: { type: String, enum: ['pending', 'processing', 'ready', 'failed'] },
      hlsMasterUrl: { type: String },
      availableResolutions: { type: [Number] },
    },
  ])
  media: {
    type: 'image' | 'video';
    url: string;
    thumbnail?: string;
    aspectRatio?: string;
    duration?: number;
    filter?: string;
    crop?: {
      x: number;
      y: number;
      zoom: number;
    };
    status?: 'pending' | 'processing' | 'ready' | 'failed';
    hlsMasterUrl?: string;
    availableResolutions?: number[];
  }[];

  @Prop({ required: false })
  caption?: string;

  @Prop([String])
  hashtags: string[];

  @Prop([{ type: MongooseSchema.Types.ObjectId, ref: 'User' }])
  mentions: string[];

  @Prop([
    {
      userId: { type: MongooseSchema.Types.ObjectId, ref: 'User' },
      x: Number,
      y: Number,
      mediaIndex: Number,
    },
  ])
  taggedUsers: {
    userId: string;
    x: number;
    y: number;
    mediaIndex: number;
  }[];

  @Prop({ type: Object })
  location: {
    name?: string;
    address?: string;
    lat?: number;
    lng?: number;
    placeId?: string;
  };

  @Prop({
    type: String,
    enum: ['Public', 'Followers', 'Private', 'Only Me', 'Connections'],
    default: 'Public',
  })
  audience: string;

  /** For audience === 'Connections': specific user IDs that can see this post.
   *  Empty/absent means fall through to mutual-connection logic (legacy).
   *  When populated, ONLY these specific users + the author can view the post. */
  @Prop([{ type: MongooseSchema.Types.ObjectId, ref: 'User' }])
  allowedViewerIds?: string[];

  @Prop()
  scheduledAt?: Date;

  @Prop({ default: 0 })
  likeCount: number;

  @Prop({ default: 0 })
  commentCount: number;

  @Prop({ default: 0 })
  shareCount: number;

  @Prop({ default: 0 })
  saveCount: number;

  @Prop({ default: false })
  isDraft: boolean;

  @Prop({ default: true })
  allowComments: boolean;

  @Prop({ default: false })
  hideLikeCount: boolean;

  @Prop({ default: 0, index: true })
  engagementScore: number;

  @Prop({ default: false })
  isHidden: boolean;

  // PDF Support (LinkedIn Style)
  @Prop({ type: String, enum: ['image', 'video', 'pdf'], default: 'image' })
  fileType: string;

  @Prop({
    type: {
      url: String,
      duration: Number,
      startTime: Number,
      volume: Number,
      waveform: String,
      uploadedBy: { type: MongooseSchema.Types.ObjectId, ref: 'User' },
    },
  })
  audio?: {
    url: string;
    duration: number;
    startTime: number;
    volume: number;
    waveform?: string;
    uploadedBy: string;
  };

  @Prop()
  pdfUrl?: string;

  @Prop()
  pdfPageCount?: number;

  @Prop()
  pdfFileName?: string;

  @Prop([String])
  pdfThumbnails?: string[];
}

export type PostDocument = Post & Document;

export const PostSchema = SchemaFactory.createForClass(Post);

// Performance Indexes
PostSchema.index({ authorId: 1, createdAt: -1 });
PostSchema.index({ createdAt: -1 });
PostSchema.index({ engagementScore: -1, createdAt: -1 });
PostSchema.index({ likeCount: -1 });
PostSchema.index({ commentCount: -1 });

// Add text search index for caption and hashtags
PostSchema.index({ caption: 'text', hashtags: 'text' });
