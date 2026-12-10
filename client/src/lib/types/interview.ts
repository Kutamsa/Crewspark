export interface InterviewConfig {
    type: 'normal' | 'resume';
    techStack?: string[];
    experience?: number;
    duration?: number;
    experienceLevel?: 'entry' | 'mid' | 'senior' | 'lead';
    voicePreference: 'male' | 'female';
    resumeFile?: File;
    resumeText?: string;
}

export interface Question {
    question: string;
    topic: string;
    difficulty: string;
    expectedAnswer?: string;
}

export interface TranscriptMessage {
    speaker: 'ai' | 'user';
    text: string;
    timestamp: Date;
    audioUrl?: string;
}

export interface InterviewSession {
    _id: string;
    userId: string;
    type: 'normal' | 'resume';
    config: InterviewConfig;
    questions: Question[];
    transcript: TranscriptMessage[];
    status: 'pending' | 'in-progress' | 'completed' | 'cancelled';
    startedAt?: Date;
    completedAt?: Date;
    feedbackId?: string;
}

export interface Feedback {
    _id: string;
    sessionId: string;
    overallScore: number;
    technicalScore: number;
    communicationScore: number;
    strengths: string[];
    improvements: string[];
    detailedAnalysis: Array<{
        question: string;
        topic?: string;
        userAnswer: string;
        score: number;
        feedback: string;
        detailedAnswer: string;
    }>;
    recommendations: string[];
}
