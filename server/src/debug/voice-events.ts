export enum VoiceEvent {
  MIC_START = 'MIC_START',
  MIC_END = 'MIC_END',
  STT_PARTIAL = 'STT_PARTIAL',
  STT_FINAL = 'STT_FINAL',
  AI_START = 'AI_START',
  AI_CHUNK = 'AI_CHUNK',
  AI_END = 'AI_END',
  TTS_START = 'TTS_START',
  TTS_END = 'TTS_END',
  AUDIO_PLAY_START = 'AUDIO_PLAY_START',
  AUDIO_PLAY_END = 'AUDIO_PLAY_END',
  TURN_START = 'TURN_START',
  TURN_COMPLETE = 'TURN_COMPLETE',
  TURN_ERROR = 'TURN_ERROR',
  AUDIO_STREAM_START = 'AUDIO_STREAM_START', // Added based on requirements in user prompt
  AUDIO_STREAM_END = 'AUDIO_STREAM_END', // Added based on requirements in user prompt
}

export interface VoiceTimelineEvent {
  type: VoiceEvent;
  timestamp: number;
  meta?: any;
  sessionId?: string;
  turnId?: string;
}
