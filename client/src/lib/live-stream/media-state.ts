/**
 * Shared live-stream media state helpers (host ↔ viewer sync).
 * Single source of truth: socket `stream:media_state` + WebRTC track presence.
 */

export type HostMediaState = {
    isCameraOff: boolean;
    isMuted: boolean;
    isScreenSharing: boolean;
    isBroadcastPaused: boolean;
    pipPosition: { x: number; y: number };
};

export const DEFAULT_HOST_MEDIA_STATE: HostMediaState = {
    isCameraOff: true,
    isMuted: false,
    isScreenSharing: false,
    isBroadcastPaused: false,
    pipPosition: { x: 85, y: 80 },
};

/** Parse booleans from socket/Redis payloads (avoids !!"false" === true). */
export function parseSocketBool(value: unknown, fallback = false): boolean {
    if (value === true || value === 1) return true;
    if (value === false || value === 0) return false;
    if (typeof value === 'string') {
        const v = value.toLowerCase().trim();
        if (v === 'true' || v === '1') return true;
        if (v === 'false' || v === '0') return false;
    }
    return fallback;
}

export function parseHostMediaState(
    data: Record<string, unknown>,
    previous: HostMediaState = DEFAULT_HOST_MEDIA_STATE,
): HostMediaState {
    return {
        isCameraOff: parseSocketBool(data.isCameraOff, previous.isCameraOff),
        isMuted: parseSocketBool(data.isMuted, previous.isMuted),
        isScreenSharing: parseSocketBool(data.isScreenSharing, previous.isScreenSharing),
        isBroadcastPaused: parseSocketBool(data.isBroadcastPaused, previous.isBroadcastPaused),
        pipPosition:
            (data.pipPosition as HostMediaState['pipPosition']) || previous.pipPosition,
    };
}

/** Viewer UI mode — WebRTC tracks override stale socket when present. */
export type ViewerPlaybackMode =
    | 'idle'
    | 'thumbnail'           // host camera off — poster/avatar
    | 'connecting-webrtc'   // host camera on, waiting for WebRTC track
    | 'webrtc-live'         // subscribed camera or screen
    | 'mux-hls';            // fallback (no thumbnail poster)

export function deriveViewerPlaybackMode(args: {
    streamStatus: string;
    hostMedia: HostMediaState;
    hasScreenTrack: boolean;
    hasCameraTrack: boolean;
    hasMainVideoTrack: boolean;
    webrtcConnected?: boolean;
}): ViewerPlaybackMode {
    const { streamStatus, hostMedia, hasScreenTrack, hasCameraTrack, hasMainVideoTrack } = args;

    if (streamStatus !== 'live') return 'idle';

    // Screen share always wins (main = screen, camera = PiP)
    if (hasScreenTrack || (hostMedia.isScreenSharing && hasMainVideoTrack)) {
        return 'webrtc-live';
    }

    // Active camera WebRTC — show live video regardless of socket lag
    if (hasCameraTrack) {
        return 'webrtc-live';
    }

    if (!hostMedia.isCameraOff) {
        return 'connecting-webrtc';
    }

    return 'thumbnail';
}
