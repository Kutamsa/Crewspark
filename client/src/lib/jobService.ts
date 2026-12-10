import apiClient from './api-client';

export interface ScreeningQuestion {
    id: number;
    text: string;
    type: string;
    required: boolean;
}

export interface Job {
    _id?: string;
    id?: string; // For compatibility
    title: string;
    company: string;
    industry?: string;
    companyWebsite?: string;
    aboutCompany?: string;
    companyLogo?: string;
    location: string;
    category: string;
    type: string;
    workMode?: string;
    salaryMin?: number;
    salaryMax?: number;
    description: string;
    responsibilities?: string[] | string;
    qualifications?: string[] | string;
    skills: string[];
    experienceLevel?: string;
    education?: string;
    portfolioRequired?: boolean;
    applicationMethod?: 'internal' | 'external';
    externalUrl?: string;
    screeningQuestions?: ScreeningQuestion[];
    hiringStages?: string[];
    status?: 'active' | 'closed' | 'draft' | 'paused' | 'archived';
    views?: number;
    clicks?: number;
    createdAt?: string;
    updatedAt?: string;
    employer?: any;
    applicantsCount?: number;
    applicantAvatars?: string[];
}

const ensureId = (id: any): string => {
    if (typeof id === 'string') return id;
    if (id && typeof id === 'object' && (id._id || id.id)) return id._id || id.id;
    return String(id);
};

export const jobService = {
    getJobs: async (filters: any = {}) => {
        const response = await apiClient.get('/jobs', { params: filters });
        return Array.isArray(response.data) ? response.data : (response.data.data || []);
    },

    getMatchedJobs: async (filters: any = {}) => {
        const response = await apiClient.get('/jobs/matched', { params: filters });
        return response.data;
    },

    getSimilarJobs: async (jobId: string) => {
        const response = await apiClient.get(`/jobs/${ensureId(jobId)}/similar`);
        return response.data;
    },

    getAiMatchForJob: async (jobId: string) => {
        const response = await apiClient.get(`/jobs/${ensureId(jobId)}/ai-match`);
        return response.data;
    },

    getMyStats: async (): Promise<{
        totalPostings: number;
        activeJobs: number;
        totalViews: number;
        totalClicks: number;
        totalCandidates: number;
    }> => {
        const response = await apiClient.get('/jobs/my-stats');
        return response.data;
    },

    getMyPostings: async () => {
        const response = await apiClient.get('/jobs/my-postings');
        return response.data;
    },

    getMyDrafts: async () => {
        const response = await apiClient.get('/jobs/my-postings');
        const data = response.data;
        const list = Array.isArray(data) ? data : [];
        return list.filter((job: any) => job.status === 'draft');
    },

    getJobById: async (id: any) => {
        const response = await apiClient.get(`/jobs/${ensureId(id)}`);
        return response.data;
    },

    addJob: async (jobData: Partial<Job>) => {
        const response = await apiClient.post('/jobs', jobData);
        return response.data;
    },

    updateJob: async (id: any, updates: Partial<Job>) => {
        const response = await apiClient.patch(`/jobs/${ensureId(id)}`, updates);
        return response.data;
    },

    deleteJob: async (id: any) => {
        const response = await apiClient.delete(`/jobs/${ensureId(id)}`);
        return response.data;
    },

    trackClick: async (id: string) => {
        const response = await apiClient.post(`/jobs/${id}/click`);
        return response.data;
    },

    // Applications Section
    apply: async (jobId: string, data: {
        experienceSnapshot?: any[];
        educationSnapshot?: any[];
        screeningAnswers?: any[];
        personalInfoSnapshot?: any;
        resumeUrl?: string;
        skillsSnapshot?: string[];
        coverLetter?: string;
    }) => {
        const response = await apiClient.post('/applications', { jobId, ...data });
        return response.data;
    },

    getMyApplications: async () => {
        const response = await apiClient.get(`/applications/my-applications?t=${new Date().getTime()}`);
        return response.data;
    },

    getApplicationsByJob: async (jobId: string) => {
        const response = await apiClient.get(`/applications/job/${jobId}?t=${new Date().getTime()}`);
        return response.data;
    },

    updateApplicationStatus: async (applicationId: string, status: string) => {
        const response = await apiClient.patch(`/applications/${applicationId}/status`, { status });
        return response.data;
    },

    getApplicationById: async (applicationId: string) => {
        const response = await apiClient.get(`/applications/${applicationId}/detail?t=${new Date().getTime()}`);
        return response.data;
    },

    // Saved Jobs Section
    getSavedJobs: async () => {
        const response = await apiClient.get('/jobs/saved');
        return response.data;
    },

    getSavedJobIds: async () => {
        const response = await apiClient.get('/jobs/saved-ids');
        return response.data;
    },

    saveJob: async (jobId: string) => {
        const response = await apiClient.post(`/jobs/${jobId}/save`);
        return response.data;
    },

    unsaveJob: async (jobId: string) => {
        const response = await apiClient.delete(`/jobs/${jobId}/save`);
        return response.data;
    },

    withdrawApplication: async (applicationId: string) => {
        const response = await apiClient.delete(`/applications/${applicationId}`);
        return response.data;
    },

    reportJob: async (jobId: string, reason: string, details?: string) => {
        const response = await apiClient.post(`/jobs/${jobId}/report`, { reason, details });
        return response.data;
    },

    // Recruiter Action Methods
    viewApplication: async (applicationId: string) => {
        const response = await apiClient.post(`/applications/${applicationId}/view-application`);
        return response.data;
    },

    viewResume: async (applicationId: string) => {
        const response = await apiClient.post(`/applications/${applicationId}/view-resume`);
        return response.data;
    },

    updateRemarks: async (applicationId: string, remarks: string) => {
        const response = await apiClient.patch(`/applications/${applicationId}/remarks`, { remarks });
        return response.data;
    },

    toggleHold: async (applicationId: string, onHold: boolean) => {
        const response = await apiClient.patch(`/applications/${applicationId}/hold`, { onHold });
        return response.data;
    }
};
