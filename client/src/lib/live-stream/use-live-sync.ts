'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient from '@/lib/api-client';
import { liveLog } from './logger';
import { DEFAULT_HOST_MEDIA_STATE, parseHostMediaState, type HostMediaState } from './media-state';

export type LiveSyncPayload = {
    serverNow: string;
    status: string;
    liveStartedAt?: string | null;
    viewerCount: number;
    peakViewerCount?: number;
    mediaState?: HostMediaState | null;
    viewers?: any[];
};

/**
 * Server-authoritative poll for timer, viewer count, and media state.
 * Fixes client-only timers stuck at 00:00:00 and stale viewer counts.
 */
export function useLiveSync(streamId: string | undefined, enabled: boolean) {
    const [sync, setSync] = useState<LiveSyncPayload | null>(null);
    const serverOffsetMsRef = useRef(0);

    const fetchSync = useCallback(async () => {
        if (!streamId || !enabled) return;
        try {
            const { data } = await apiClient.get(`/live/streams/${streamId}/live-sync`);
            const payload: LiveSyncPayload = data?.data ?? data;
            if (payload?.serverNow) {
                serverOffsetMsRef.current =
                    new Date(payload.serverNow).getTime() - Date.now();
            }
            setSync(payload);
            liveLog('sync', payload);
        } catch (e) {
            liveLog('sync-error', e);
        }
    }, [streamId, enabled]);

    useEffect(() => {
        if (!streamId || !enabled) return;
        fetchSync();
        const int = setInterval(fetchSync, 4000);
        return () => clearInterval(int);
    }, [streamId, enabled, fetchSync]);

    const getElapsedSeconds = useCallback((): number => {
        if (!sync?.liveStartedAt) return 0;
        const start = new Date(sync.liveStartedAt).getTime();
        if (Number.isNaN(start)) return 0;
        const now = Date.now() + serverOffsetMsRef.current;
        return Math.max(0, Math.floor((now - start) / 1000));
    }, [sync?.liveStartedAt]);

    const parsedMediaState: HostMediaState = sync?.mediaState
        ? parseHostMediaState(sync.mediaState as Record<string, unknown>, DEFAULT_HOST_MEDIA_STATE)
        : DEFAULT_HOST_MEDIA_STATE;

    return {
        sync,
        fetchSync,
        getElapsedSeconds,
        serverOffsetMsRef,
        parsedMediaState,
    };
}
