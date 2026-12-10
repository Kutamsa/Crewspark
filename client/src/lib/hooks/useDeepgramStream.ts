/**
 * useDeepgramStream
 *
 * Manages a persistent Deepgram streaming WebSocket that receives raw PCM-16
 * audio chunks and returns live transcripts + utterance-end events.
 *
 * The hook is intentionally low-level: it doesn't touch the microphone.
 * The caller (session page) is responsible for piping audio via sendAudio().
 *
 * Deepgram params chosen for interview use:
 *   - nova-3:          fastest + most accurate general model
 *   - utterance_end_ms=1200: 1.2s of silence = end of answer (generous for thinking pauses)
 *   - endpointing=300: early endpointing for faster first-word latency
 *   - smart_format:    punctuation + capitalisation in transcripts
 *   - interim_results: show live captions as user speaks
 */

import { useRef, useCallback } from 'react';

export interface DeepgramCallbacks {
  /** Called continuously while the user is speaking (not final). */
  onInterim: (text: string) => void;
  /** Called when Deepgram finalises a word/phrase segment. */
  onFinal: (text: string) => void;
  /**
   * Called when Deepgram detects end-of-utterance (silence after speech).
   * This replaces the old 800ms silence timer — Deepgram's VAD is far more
   * accurate. The text is the complete accumulated sentence so far.
   */
  onUtteranceEnd: (fullText: string) => void;
  onError?: (error: string) => void;
  onConnected?: () => void;
}

const DG_URL = [
  'wss://api.deepgram.com/v1/listen',
  '?model=nova-3',
  '&language=en-US',
  '&encoding=linear16',
  '&sample_rate=16000',
  '&channels=1',
  '&interim_results=true',
  '&utterance_end_ms=1200',
  '&endpointing=300',
  '&vad_events=true',
  '&smart_format=true',
].join('');

export function useDeepgramStream(callbacks: DeepgramCallbacks) {
  const wsRef = useRef<WebSocket | null>(null);
  /** Accumulates final transcript segments within one utterance. */
  const finalBufferRef = useRef('');
  const callbacksRef = useRef(callbacks);
  // Keep callbacks ref fresh without needing to reconnect on re-render
  callbacksRef.current = callbacks;

  const connect = useCallback(async (token: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(DG_URL, ['token', token]);
      wsRef.current = ws;

      ws.onopen = () => {
        callbacksRef.current.onConnected?.();
        resolve();
      };

      ws.onerror = (ev) => {
        callbacksRef.current.onError?.('Deepgram WebSocket error');
        reject(new Error('Deepgram WS failed to open'));
      };

      ws.onclose = () => {
        wsRef.current = null;
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string);

          if (data.type === 'Results') {
            const alt = data.channel?.alternatives?.[0];
            if (!alt) return;
            const text: string = alt.transcript ?? '';
            if (!text) return;

            if (data.is_final) {
              // Accumulate finals — Deepgram can fire multiple is_final events
              // before an UtteranceEnd, one per speech segment.
              finalBufferRef.current = (finalBufferRef.current + ' ' + text).trim();
              callbacksRef.current.onFinal(finalBufferRef.current);
            } else {
              // Interim: show the in-progress text alongside the accumulated finals
              const displayText = (finalBufferRef.current + ' ' + text).trim();
              callbacksRef.current.onInterim(displayText);
            }
          }

          if (data.type === 'UtteranceEnd') {
            const fullText = finalBufferRef.current.trim();
            if (fullText) {
              callbacksRef.current.onUtteranceEnd(fullText);
              finalBufferRef.current = '';
            }
          }
        } catch {
          // Malformed JSON from Deepgram — ignore
        }
      };
    });
  }, []);

  /**
   * Send a chunk of raw PCM-16 (mono, 16 kHz) to Deepgram.
   * Called from AudioWorklet/ScriptProcessor on every audio frame.
   */
  const sendAudio = useCallback((pcm16Buffer: ArrayBuffer) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(pcm16Buffer);
    }
  }, []);

  /**
   * Flush any remaining buffer and close the WebSocket cleanly.
   * Deepgram will emit a final UtteranceEnd before closing.
   */
  const disconnect = useCallback(() => {
    finalBufferRef.current = '';
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        // Ask Deepgram to flush and send final results
        wsRef.current.send(JSON.stringify({ type: 'CloseStream' }));
      }
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  /** True if the WebSocket is currently open. */
  const isConnected = useCallback(
    () => wsRef.current?.readyState === WebSocket.OPEN,
    [],
  );

  return { connect, sendAudio, disconnect, isConnected };
}
