export enum VoiceEvent {
    MIC_START = 'MIC_START',
    MIC_END = 'MIC_END',
    STT_PARTIAL = 'STT_PARTIAL',
    STT_FINAL = 'STT_FINAL',
    TURN_START = 'TURN_START',
    AI_START = 'AI_START',
    AI_CHUNK = 'AI_CHUNK',
    AI_END = 'AI_END',
    TTS_START = 'TTS_START',
    TTS_END = 'TTS_END',
    AUDIO_PLAY_START = 'AUDIO_PLAY_START',
    AUDIO_PLAY_END = 'AUDIO_PLAY_END',
    TURN_COMPLETE = 'TURN_COMPLETE',
    TURN_ERROR = 'TURN_ERROR'
}

export interface VoiceTimelineEvent {
    id?: string;
    startTime?: number;
    endTime?: number;
    text?: string;
    type: VoiceEvent;
    timestamp: number;
    meta?: any;
}
