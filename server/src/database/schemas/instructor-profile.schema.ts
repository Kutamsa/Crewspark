import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type InstructorProfileDocument = InstructorProfile & Document;

@Schema({ timestamps: true })
export class InstructorProfile {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
  })
  userId: MongooseSchema.Types.ObjectId;

  @Prop() professionalTitle?: string;
  @Prop() description?: string;
  @Prop({ type: [String], default: [] }) skills: string[];
  @Prop({ type: [String], default: [] }) languages: string[];
  @Prop({ type: [String], default: [] }) expertise: string[];
  @Prop({ default: true }) isAvailable: boolean;

  @Prop({
    type: String,
    enum: ['available', 'busy', 'away'],
    default: 'available',
  })
  availabilityStatus: string;

  @Prop() experienceYears?: number;
  @Prop({ type: [String], default: [] }) companies: string[];

  @Prop({
    type: [
      {
        role: String,
        company: String,
        period: String,
        desc: String,
      },
    ],
    _id: false,
    default: [],
  })
  experience: {
    role: string;
    company: string;
    period: string;
    desc: string;
  }[];

  @Prop({
    type: [
      {
        title: String,
        issuer: String,
        year: String,
      },
    ],
    _id: false,
    default: [],
  })
  certifications: {
    title: string;
    issuer: string;
    year: string;
  }[];

  @Prop({
    type: {
      teachingLevels: {
        type: [String],
        default: ['Beginner', 'Intermediate', 'Advanced'],
      },
      teachingStyle: { type: String, default: 'Practical / Hands-on' },
    },
    default: {
      teachingLevels: ['Beginner', 'Intermediate', 'Advanced'],
      teachingStyle: 'Practical / Hands-on',
    },
    _id: false,
  })
  teachingPreferences: {
    teachingLevels: string[];
    teachingStyle: string;
  };

  @Prop({
    type: {
      availableDays: {
        type: [String],
        default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      },
      timezone: { type: String, default: 'Asia/Kolkata' },
      sessionDuration: { type: Number, default: 60 },
      breakBetween: { type: Number, default: 15 },
      advanceBooking: { type: Number, default: 7 },
      bufferTime: { type: Number, default: 10 },
      instantBook: { type: Boolean, default: false },
    },
    default: {
      availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      timezone: 'Asia/Kolkata',
      sessionDuration: 60,
      breakBetween: 15,
      advanceBooking: 7,
      bufferTime: 10,
      instantBook: false,
    },
    _id: false,
  })
  availability: {
    availableDays: string[];
    timezone: string;
    sessionDuration: number;
    breakBetween: number;
    advanceBooking: number;
    bufferTime: number;
    instantBook: boolean;
  };

  @Prop({
    type: {
      activeTypes: { type: [String], default: [] },
      pricePerSession: { type: Number, default: 0 },
      maxStudentsPerSlot: { type: Number, default: 1 },
      sessionInstructions: { type: String, default: '' },
      cancellationPolicy: { type: String, default: '24_hours' },
    },
    default: {
      activeTypes: [],
      pricePerSession: 0,
      maxStudentsPerSlot: 1,
      sessionInstructions: '',
      cancellationPolicy: '24_hours',
    },
    _id: false,
  })
  mentorshipConfig: {
    activeTypes: string[];
    pricePerSession: number;
    maxStudentsPerSlot: number;
    sessionInstructions: string;
    cancellationPolicy: string;
  };

  @Prop({
    type: {
      autoTranscript: { type: Boolean, default: true },
      smartSummary: { type: Boolean, default: true },
      chapterMarkers: { type: Boolean, default: false },
      contentModeration: { type: Boolean, default: true },
      engagementInsights: { type: Boolean, default: false },
    },
    default: {
      autoTranscript: true,
      smartSummary: true,
      chapterMarkers: false,
      contentModeration: true,
      engagementInsights: false,
    },
    _id: false,
  })
  aiContentTools: {
    autoTranscript: boolean;
    smartSummary: boolean;
    chapterMarkers: boolean;
    contentModeration: boolean;
    engagementInsights: boolean;
  };

  @Prop({
    type: [
      {
        courseId: { type: MongooseSchema.Types.ObjectId, ref: 'Course' },
        courseTitle: { type: String },
        role: { type: String, default: 'Instructor' },
        canEdit: { type: Boolean, default: false },
        canPublish: { type: Boolean, default: false },
        isLead: { type: Boolean, default: false },
      },
    ],
    default: [],
    _id: false,
  })
  courseAuthority: {
    courseId: MongooseSchema.Types.ObjectId;
    courseTitle: string;
    role: string;
    canEdit: boolean;
    canPublish: boolean;
    isLead: boolean;
  }[];

  @Prop({ default: false })
  isVerifiedInstructor: boolean;

  @Prop({
    type: {
      platform: { type: String, default: 'Zoom' },
      camera: { type: String, default: 'Default' },
      microphone: { type: String, default: 'Default' },
      autoRecord: { type: Boolean, default: false },
      allowStudentVideo: { type: Boolean, default: true },
      enableChat: { type: Boolean, default: true },
      enablePolls: { type: Boolean, default: false },
      enableBreakout: { type: Boolean, default: false },
      enableWhiteboard: { type: Boolean, default: true },
      autoAdmit: { type: Boolean, default: false },
      sendReminder: { type: Boolean, default: true },
      showAttendance: { type: Boolean, default: true },
    },
    default: {
      platform: 'Zoom',
      camera: 'Default',
      microphone: 'Default',
      autoRecord: false,
      allowStudentVideo: true,
      enableChat: true,
      enablePolls: false,
      enableBreakout: false,
      enableWhiteboard: true,
      autoAdmit: false,
      sendReminder: true,
      showAttendance: true,
    },
    _id: false,
  })
  liveClassSettings: {
    platform: string;
    camera: string;
    microphone: string;
    autoRecord: boolean;
    allowStudentVideo: boolean;
    enableChat: boolean;
    enablePolls: boolean;
    enableBreakout: boolean;
    enableWhiteboard: boolean;
    autoAdmit: boolean;
    sendReminder: boolean;
    showAttendance: boolean;
  };

  @Prop({
    type: {
      publicProfile: { type: Boolean, default: true },
      allowBookings: { type: Boolean, default: true },
      showPricing: { type: Boolean, default: true },
      allowDirectMessages: { type: Boolean, default: false },
    },
    default: {
      publicProfile: true,
      allowBookings: true,
      showPricing: true,
      allowDirectMessages: false,
    },
    _id: false,
  })
  visibilityControls: {
    publicProfile: boolean;
    allowBookings: boolean;
    showPricing: boolean;
    allowDirectMessages: boolean;
  };
}

export const InstructorProfileSchema = SchemaFactory.createForClass(InstructorProfile);
InstructorProfileSchema.index({ isAvailable: 1, availabilityStatus: 1 });
