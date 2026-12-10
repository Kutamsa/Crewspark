import { z } from "zod";

export const SUBJECTS = [
    "Physics", "Maths", "Chemistry", "Biology", "CS",
    "English", "History", "Geography", "Economics", "Other"
] as const;

export const LANGUAGES = [
    "English", "Hindi", "Tamil", "Telugu", "Kannada", "Bengali", "Marathi"
] as const;

export const DIFFICULTY_LEVELS = ["Beginner", "Intermediate", "Advanced"] as const;

export const TARGET_AUDIENCES = [
    "Class 10", "Class 11", "Class 12",
    "JEE Aspirants", "NEET Aspirants", "UPSC", "CAT", "General"
] as const;

export const GRADES = [
    "Class 6", "Class 7", "Class 8", "Class 9", "Class 10",
    "Class 11", "Class 12", "Graduation", "Post-Grad"
] as const;

export const DURATION_OPTIONS = [
    { label: "30 min", value: 30 },
    { label: "45 min", value: 45 },
    { label: "1 hour", value: 60 },
    { label: "1.5 hours", value: 90 },
    { label: "2 hours", value: 120 },
    { label: "2.5 hours", value: 150 },
    { label: "3 hours", value: 180 },
    { label: "Custom", value: -1 },
];

export const CHAT_MODES = ["open", "moderated", "qa_only"] as const;
export const PRIVACY_OPTIONS = ["public", "unlisted", "followers_only"] as const;
export const RECURRING_FREQUENCIES = ["daily", "weekly", "monthly"] as const;

const emptyAsUndefined = z.preprocess(
    (v) => {
        if (v === "" || v === null || v === undefined) return undefined;
        const n = Number(v);
        return isNaN(n) ? undefined : n;
    },
    z.number().optional()
);

export const streamFormSchemaBase = z.object({
    // Section 1: Basic Info
    title: z.string().min(5, "Title must be at least 5 characters").max(100, "Title must be at most 100 characters"),
    subject: z.enum(SUBJECTS, { message: "Subject is required" }),
    topic: z.string().max(200).optional(),
    description: z.string().min(20, "Description must be at least 20 characters").max(500, "Description must be at most 500 characters").optional().or(z.literal("")).transform(v => (v === "" ? undefined : v)),
    tags: z.array(z.string()).max(3, "Maximum 3 tags allowed").default([]),
    targetAudience: z.array(z.string()).default([]),
    language: z.enum(LANGUAGES, { message: "Language is required" }),
    difficultyLevel: z.enum(DIFFICULTY_LEVELS).optional(),
    grade: z.string().optional(),

    // Section 2: Scheduling
    goLiveType: z.enum(["immediate", "scheduled"]),
    scheduledAt: z.string().optional(),
    estimatedDuration: z.number({ message: "Duration is required" }).min(15, "Minimum 15 minutes"),
    timezone: z.string().default("Asia/Kolkata"),
    isRecurring: z.boolean().default(false),
    recurringFrequency: z.enum(RECURRING_FREQUENCIES).optional(),
    recurringUntil: z.string().optional(),
    recurringDays: z.array(z.number()).optional(), // 0=Sun, 1=Mon...6=Sat

    // Section 3: Media
    thumbnailUrl: z.string().min(1, "Thumbnail is required"),
    introVideoUrl: z.string().optional(),
    teaserDuration: z.number().max(10.5, "Teaser video must be at most 10 seconds").optional(),
    bannerUrl: z.string().optional(),

    // Section 4: Stream Settings
    chatEnabled: z.boolean().default(true),
    chatMode: z.enum(CHAT_MODES).default("open"),
    slowModeEnabled: z.boolean().default(false),
    slowModeCooldown: z.number().default(10),
    privacy: z.enum(PRIVACY_OPTIONS).default("public"),
    allowReplay: z.boolean().default(true),
    allowChatReplay: z.boolean().default(true),
    enablePolls: z.boolean().default(true),
    enableQA: z.boolean().default(true),
    maxViewers: emptyAsUndefined,
    certificateEnabled: z.boolean().default(false),
    enablePractice: z.boolean().default(false),

    // Section 5: Monetization
    isFree: z.boolean().default(true),
    price: emptyAsUndefined,
    discountPrice: emptyAsUndefined,
    earlyBirdEnabled: z.boolean().default(false),
    earlyBirdPrice: emptyAsUndefined,
    earlyBirdDeadline: z.string().optional(),
});

export const streamFormSchema = streamFormSchemaBase.refine(
    (data) => {
        if (data.goLiveType === "scheduled") {
            if (!data.scheduledAt) return false;
            const scheduledDate = new Date(data.scheduledAt);
            const minTime = new Date(Date.now() + 60 * 1000); // 1 minute minimum
            return scheduledDate > minTime;
        }
        return true;
    },
    {
        message: "Scheduled time must be at least 1 minute in the future",
        path: ["scheduledAt"],
    }
);

export type StreamFormData = z.infer<typeof streamFormSchemaBase>;

export const streamFormDefaults: Partial<StreamFormData> = {
    title: "",
    subject: "Other" as any,
    topic: "",
    description: undefined,
    tags: [],
    targetAudience: [],
    language: "English",
    difficultyLevel: undefined,
    grade: undefined,
    goLiveType: "scheduled",
    estimatedDuration: 60,
    timezone: "Asia/Kolkata",
    isRecurring: false,
    thumbnailUrl: "",
    chatEnabled: true,
    chatMode: "open",
    slowModeEnabled: false,
    slowModeCooldown: 10,
    privacy: "public",
    allowReplay: true,
    allowChatReplay: true,
    enablePolls: true,
    enableQA: true,
    certificateEnabled: false,
    enablePractice: false,
    isFree: true,
    earlyBirdEnabled: false,
};
