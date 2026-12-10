import apiClient from './api-client';
import type { InterviewConfig, InterviewSession } from '@/lib/types/interview';

export const interviewApi = {
    createInterview: async (config: InterviewConfig) => {
        const { type, ...restConfig } = config;
        const response = await apiClient.post<{
            success: boolean;
            sessionId: string;
            questions: any[];
        }>('/interview/create', {
            type,
            config: restConfig
        });

        return {
            success: response.data.success,
            sessionId: response.data.sessionId,
            questions: response.data.questions
        };
    },

    uploadResume: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);

        const response = await apiClient.post<{
            success: boolean;
            resumeText: string;
            isValid: boolean;
            message?: string;
        }>('/interview/upload-resume', formData);
        return response.data;
    },

    getSession: async (sessionId: string) => {
        const response = await apiClient.get<{ success: boolean; session: InterviewSession }>(`/interview/session/${sessionId}`);
        return response.data;
    },

    getUserSessions: async (page = 1, limit = 20) => {
        const response = await apiClient.get<{
            success: boolean;
            sessions: InterviewSession[];
            total: number;
            page: number;
            totalPages: number;
        }>('/interview/history', { params: { page, limit } });
        return response.data;
    },

    getAnalytics: async () => {
        const response = await apiClient.get<any>('/interview/analytics');
        return response.data;
    },

    getFeedback: async (sessionId: string) => {
        const response = await apiClient.get<{
            success: boolean;
            feedback: any;
        }>(`/interview/feedback/${sessionId}`);
        return response.data;
    },

    /**
     * Trigger AI feedback generation for a session.
     * Returns the newly-created feedback document.
     * Use this when getFeedback returns 404 (not yet generated).
     */
    generateFeedback: async (sessionId: string) => {
        const response = await apiClient.post<{
            success: boolean;
            feedback: any;
        }>(`/interview/feedback/${sessionId}`, {}, { timeout: 120_000 }); // 2 min — AI call
        return response.data;
    },

    regenerateFeedback: async (sessionId: string) => {
        const response = await apiClient.post<{
            success: boolean;
            feedback: any;
            error?: string;
        }>(`/interview/feedback/${sessionId}/regenerate`, {}, { timeout: 120_000 });
        return response.data;
    },

};

export const aiApi = {
    parseResume: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await apiClient.post<any>('/ai/parse-resume', formData, {
            timeout: 60000, // Increase timeout to 60s for resume parsing
        });
        return response.data;
    },

    parseResumeForJob: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await apiClient.post<any>('/ai/parse-resume-for-job', formData, {
            timeout: 60000,
        });
        return response.data;
    },
};

