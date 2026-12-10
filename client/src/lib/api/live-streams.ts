import apiClient from '../api-client';

export const liveStreamsApi = {
    search: async (params: { q: string, type?: string, cursor?: string, limit?: number }) => {
        const response = await apiClient.get('/live/search', { params });
        return response.data;
    },

    getTrending: async () => {
        const response = await apiClient.get<string[]>('/live/search/trending');
        return response.data;
    },

    getRecent: async () => {
        const response = await apiClient.get<string[]>('/live/search/recent');
        return response.data;
    },

    getSuggestions: async (q: string) => {
        const response = await apiClient.get<string[]>('/live/search/suggestions', { params: { q } });
        return response.data;
    }
};
