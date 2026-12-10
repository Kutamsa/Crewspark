/**
 * useVoiceActivity
 *
 * Wraps @ricky0123/vad-web (Silero VAD v5, WASM) to provide:
 *   1. Real-time speech start / end detection.
 *   2. Raw PCM-16 audio chunks via onFrameProcessed → consumer (Deepgram).
 *
 * API note (v0.0.30):
 *   MicVAD manages its own MediaStream internally — it does NOT accept an
 *   external stream. Audio is accessed via onFrameProcessed which fires on
 *   every VAD frame (Float32Array, 16 kHz mono) regardless of speech state.
 *   We convert each frame to Int16 PCM and forward it to Deepgram, giving us
 *   continuous audio streaming without a separate ScriptProcessorNode.
 *
 * Silero thresholds tuned for interview context:
 *   - Slightly higher positiveSpeechThreshold to ignore keyboard sounds
 *   - Lower negativeSpeechThreshold to avoid cutting off answers mid-sentence
 *   - redemptionFrames=10 (~300ms silence) before onSpeechEnd fires
 *   - preSpeechPadFrames=5 includes ~150ms before VAD detects speech start
 *     so the first word is never clipped from the Deepgram transcript
 */

import { useRef, useCallback } from "react";

export interface VADCallbacks {
  /** Fires when Silero detects speech has started. */
  onSpeechStart: () => void;
  /** Fires when Silero detects the speaker has paused (VAD silence, NOT utterance end). */
  onSpeechEnd: () => void;
  /**
   * Raw PCM-16 mono 16 kHz chunk — forward directly to Deepgram.
   * Called on every VAD frame (~30ms) regardless of speech state.
   */
  onAudioChunk: (pcm16: ArrayBuffer) => void;
  onError?: (error: string) => void;
}

export function useVoiceActivity(callbacks: VADCallbacks) {
  const vadRef = useRef<any>(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const start = useCallback(async () => {
    try {
      // Lazy-load — WASM model (~2MB) only downloads on first call
      const { MicVAD } = await import("@ricky0123/vad-web");

      const vad = await MicVAD.new({
        // Assets are copied to /public/vad/ by the webpack CopyPlugin in next.config.ts.
        // baseAssetPath tells vad-web where to find the worklet bundle + ONNX model.
        baseAssetPath: "/vad/",
        onnxWASMBasePath: "/vad/",
        model: "v5",

        // Silero thresholds — tuned for interview use
        positiveSpeechThreshold: 0.55,
        negativeSpeechThreshold: 0.30,
        redemptionMs: 300,     // 300ms silence before onSpeechEnd fires
        minSpeechMs: 120,      // 120ms minimum — filters clicks and coughs
        preSpeechPadMs: 150,   // Include 150ms before speech_start (avoids clipping first word)

        /**
         * onFrameProcessed fires on EVERY frame (~30ms, Float32 16kHz mono).
         * We convert to Int16 PCM and forward to Deepgram for continuous STT.
         * This replaces the separate ScriptProcessorNode approach.
         */
        onFrameProcessed: (_probabilities: any, frame: Float32Array) => {
          // Float32 [-1, 1] → Int16 PCM
          const int16 = new Int16Array(frame.length);
          for (let i = 0; i < frame.length; i++) {
            const clamped = Math.max(-1, Math.min(1, frame[i]));
            int16[i] = clamped < 0 ? clamped * 32768 : clamped * 32767;
          }
          callbacksRef.current.onAudioChunk(int16.buffer);
        },

        onSpeechStart: () => {
          callbacksRef.current.onSpeechStart();
        },

        onSpeechEnd: (_audio: Float32Array) => {
          // audio is the full speech segment — we don't use it because we
          // already streamed it incrementally via onFrameProcessed.
          callbacksRef.current.onSpeechEnd();
        },
      });

      vadRef.current = vad;
      vad.start();
    } catch (err: any) {
      callbacksRef.current.onError?.(err?.message ?? "Failed to start voice activity detection");
    }
  }, []);

  const stop = useCallback(() => {
    if (vadRef.current) {
      vadRef.current.destroy();
      vadRef.current = null;
    }
  }, []);

  const isActive = useCallback(() => !!vadRef.current, []);

  return { start, stop, isActive };
}
