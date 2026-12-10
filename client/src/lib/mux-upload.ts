import apiClient from './api-client';
import axios from 'axios';

interface MuxUploadOptions {
    onProgress?: (progress: number) => void;
}

interface MuxUploadResult {
    uploadId: string;
    assetId?: string;
    playbackId?: string;
    duration?: number;
    status?: string;
}

/**
 * Uploads a file directly to Mux using Direct Uploads.
 *
 * IMPORTANT: The flow is:
 *   1. Backend creates a Mux Direct Upload slot → returns { id, url }
 *   2. File is PUT directly to Mux's URL (bypasses backend)
 *   3. We poll the upload status until the asset_id is returned
 *   4. We poll the asset status until it's ready with a playback_id
 *
 * To avoid duplicate Mux assets when an upload appears to fail:
 * - If step 1 fails → safe to retry (no asset created yet)
 * - If step 2 succeeds → video data is in Mux; do NOT retry the whole flow
 *   (the uploadId is returned so the UI can poll later)
 * - If polling times out → return uploadId so the caller knows to wait,
 *   not to re-upload the file
 */
export const uploadToMux = async (file: File, options: MuxUploadOptions = {}): Promise<MuxUploadResult> => {
    const { onProgress } = options;

    // ─── Step 1: Get Direct Upload URL ───────────────────────────────────────
    // If this fails, no Mux slot was created — safe to retry entirely.
    let id: string;
    let uploadUrl: string;

    try {
        const { data: uploadData } = await apiClient.post('/courses/mux-upload');
        id = uploadData.id;
        uploadUrl = uploadData.url;
    } catch (error: any) {
        console.error('[Mux] Failed to create upload slot:', error);

        const status = error.response?.status;
        const errorData = error.response?.data;
        const errorMessage = errorData?.message || errorData?.error?.message || '';

        if (status === 400) {
            if (errorMessage.includes('Free plan is limited') || errorMessage.includes('limit')) {
                throw new Error('❌ Mux Upload Limit Reached\n\nYour Mux free plan allows only 10 videos. Please delete old videos from your Mux dashboard (https://dashboard.mux.com/) or upgrade your plan.');
            }
            throw new Error(`Mux Upload Failed: ${errorMessage || 'Invalid request. Please try again.'}`);
        }
        if (status === 401 || status === 403) {
            throw new Error('Mux Authentication Failed: Your Mux API credentials may be invalid. Please check your MUX_TOKEN_ID and MUX_TOKEN_SECRET in the backend .env file.');
        }
        if (status === 404) {
            throw new Error('Mux API endpoint not found. Please ensure your backend is running correctly.');
        }
        if (status >= 500) {
            throw new Error('Mux Server Error: The Mux service is temporarily unavailable. Please try again in a few minutes.');
        }
        if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
            throw new Error('Network Error: Cannot connect to the server. Please check your internet connection and ensure the backend is running.');
        }
        throw new Error(error.message || 'Failed to create Mux upload slot. Please try again.');
    }

    // ─── Step 2: Upload file directly to Mux ─────────────────────────────────
    // CRITICAL: Once this PUT succeeds, Mux has the video data.
    // DO NOT re-upload on polling failure — just return the uploadId.
    let fileUploadSucceeded = false;
    try {
        const headers: Record<string, string> = {};
        if (file.type) {
            headers['Content-Type'] = file.type;
        }

        await axios.put(uploadUrl, file, {
            headers,
            // 30-minute timeout for large files
            timeout: 30 * 60 * 1000,
            onUploadProgress: (progressEvent) => {
                if (progressEvent.total) {
                    const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                    if (onProgress) onProgress(percentCompleted);
                }
            },
        });
        fileUploadSucceeded = true;
    } catch (error: any) {
        console.error('[Mux] File upload (PUT) failed:', error);
        // The file upload itself failed — the asset slot was created but got no data.
        // This is relatively safe to retry, but the orphaned upload slot will expire.
        throw new Error(
            error.response?.data?.message ||
            error.message ||
            'Failed to upload video data to Mux. Please try again.'
        );
    }

    // ─── Step 3: Poll for upload → asset_id ──────────────────────────────────
    // Give the upload 2 minutes to be processed (large files need more time).
    let assetId: string | undefined;
    const maxUploadAttempts = 60; // 60 × 2s = 2 minutes

    for (let attempts = 0; attempts < maxUploadAttempts; attempts++) {
        try {
            const { data: statusData } = await apiClient.get(`/courses/mux-upload/${id}`);
            console.log(`[Mux] Upload poll attempt ${attempts + 1}/${maxUploadAttempts}:`, statusData.status, statusData.asset_id);

            if (statusData.status === 'asset_created' || statusData.status === 'completed') {
                if (statusData.asset_id) {
                    assetId = statusData.asset_id;
                    break;
                }
            }

            if (statusData.status === 'errored') {
                throw new Error('Mux upload failed during processing. Please try again.');
            }
        } catch (err: any) {
            if (err.message?.includes('Mux upload failed')) throw err;
            console.warn(`[Mux] Upload poll attempt ${attempts + 1} failed:`, err.message);
        }

        await new Promise(resolve => setTimeout(resolve, 2000));
    }

    if (!assetId) {
        // The file upload SUCCEEDED (Mux has the video) but we couldn't get the asset_id
        // in time. Return the uploadId so the UI can display "processing" rather than "failed".
        // The user should NOT re-upload.
        console.warn('[Mux] Upload completed but asset_id not returned after polling. Video is still processing in Mux.');
        return {
            uploadId: id,
            status: 'processing',
        };
    }

    // ─── Step 4: Poll for asset → playback_id ────────────────────────────────
    // Asset encoding can take a few minutes for long videos.
    let playbackId: string | undefined;
    let duration: number | undefined;
    let assetStatus: string | undefined;
    const maxAssetAttempts = 60; // 60 × 2s = 2 minutes

    for (let assetAttempts = 0; assetAttempts < maxAssetAttempts; assetAttempts++) {
        try {
            const { data: assetData } = await apiClient.get(`/courses/mux-asset/${assetId}`);
            console.log(`[Mux] Asset poll attempt ${assetAttempts + 1}/${maxAssetAttempts}:`, {
                status: assetData.status,
                playback_ids: assetData.playback_ids,
            });

            assetStatus = assetData.status;
            duration = assetData.duration;

            // Find the playback ID (public preferred, signed accepted)
            const validPlayback = assetData.playback_ids?.find(
                (p: any) => p.policy === 'public' || p.policy === 'signed'
            );
            if (validPlayback?.id) {
                playbackId = validPlayback.id;
                console.log('[Mux] Got playback ID:', playbackId);
                break;
            }

            // Ready but no playback IDs — unusual but stop polling
            if (assetData.status === 'ready' && !assetData.playback_ids?.length) {
                console.warn('[Mux] Asset is ready but has no playback IDs');
                break;
            }

            if (assetData.status === 'errored') {
                throw new Error('Mux asset encoding failed. Please try uploading again.');
            }
        } catch (err: any) {
            if (err.message?.includes('encoding failed')) throw err;
            console.warn(`[Mux] Asset poll attempt ${assetAttempts + 1} failed:`, err.message);
        }

        await new Promise(resolve => setTimeout(resolve, 2000));
    }

    if (!playbackId) {
        // Asset is created but not yet ready. Return assetId so the UI can save it
        // and the video can be accessed once encoding completes.
        console.warn('[Mux] Could not get playbackId after polling. Asset may still be encoding.');
    }

    return {
        uploadId: id,
        assetId,
        playbackId,
        duration,
        status: assetStatus,
    };
};
