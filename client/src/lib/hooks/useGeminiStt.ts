/**
 * useGeminiStt  — Stop/Start Echo-Free Architecture
 *
 * ## Why we stop recognition during AI speech (not just gate it)
 *
 * The Web Speech API (Chrome/Edge) accumulates audio in an internal browser
 * buffer. Discarding results via a software "isCapturing" gate does NOT prevent
 * the browser from recording AI audio — it just throws results away AFTER
 * they've already been transcribed. Critically, Chrome delivers final results
 * AFTER a silence gap, which means:
 *
 *   AI speaks → gate closes → AI audio recorded in buffer → silence gap
 *   → gate opens → Chrome flushes buffered AI transcript → ECHO SUBMITTED ✗
 *
 * The ONLY production-safe solution is to call recognition.stop() as soon as
 * the AI starts speaking, and call recognition.start() again after the AI
 * finishes. This guarantees the browser records zero audio during AI playback.
 *
 * ## Public API
 *
 *   connect()      – Request mic permission and warm up the engine.
 *                    Does NOT start recognition yet. Call startCapture() to begin.
 *   startCapture() – Start recording user speech (call after AI finishes speaking).
 *   stopCapture()  – Stop recording (call when AI starts speaking or user submits).
 *   disconnect()   – Full teardown; safe to call multiple times.
 *   resetBuffer()  – Clear internal text buffer without stopping recognition.
 *   isConnected()  – True if the hook is active (either capturing or standing by).
 *   sendAudio()    – No-op kept for API compatibility.
 *
 * ## Callback contract
 *
 *   onInterim(text)        – live in-progress transcript
 *   onFinal(text)          – finalised segment
 *   onUtteranceEnd(text)   – silence after speech = end of answer
 *   onError(msg)           – non-fatal error
 *   onConnected()          – fired once after mic permission granted
 */

import { useRef, useCallback } from 'react';

// ─── Web Speech API type shims ────────────────────────────────────────────────

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  readonly [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onend: ((this: SpeechRecognitionInstance, ev: Event) => any) | null;
  onerror: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionErrorEvent) => any) | null;
  onresult: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionEvent) => any) | null;
  onstart: ((this: SpeechRecognitionInstance, ev: Event) => any) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

// ─── Callback interface ───────────────────────────────────────────────────────

export interface GeminiSttCallbacks {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onUtteranceEnd: (fullText: string) => void;
  onError?: (error: string) => void;
  onConnected?: () => void;
  /** @deprecated No longer used — stop/start architecture replaces the gate. */
  isCapturing?: () => boolean;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/** Fire onUtteranceEnd after this silence window. */
const UTTERANCE_END_MS = 2200;

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useGeminiStt(callbacks: GeminiSttCallbacks) {
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  // ── Internal state ──────────────────────────────────────────────────────────
  const recognitionRef   = useRef<SpeechRecognitionInstance | null>(null);
  const finalBufferRef   = useRef('');
  const interimBufferRef = useRef('');
  const silenceTimerRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimerRef  = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * shouldRunRef: true = hook is fully active (connect() called, disconnect() not yet called).
   * isCapturingRef: true = recognition should be running right now (user's turn).
   *
   * The two flags are intentionally separate so stopCapture/startCapture can
   * pause/resume recognition without fully tearing down the hook.
   */
  const shouldRunRef     = useRef(false);
  const isCapturingRef   = useRef(false);
  const connectedOnceRef = useRef(false);

  // ── Silence timer ───────────────────────────────────────────────────────────

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const resetSilenceTimer = useCallback(() => {
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(() => {
      const fullText = (finalBufferRef.current || interimBufferRef.current).trim();
      if (fullText) {
        callbacksRef.current.onUtteranceEnd(fullText);
        finalBufferRef.current   = '';
        interimBufferRef.current = '';
      }
    }, UTTERANCE_END_MS);
  }, [clearSilenceTimer]);

  // ── Recognition instance management ────────────────────────────────────────

  /**
   * Tear down the currently active recognition instance cleanly.
   * Does NOT modify shouldRunRef or isCapturingRef.
   */
  const destroyInstance = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend    = null;
        recognitionRef.current.onerror  = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
      } catch { /* ignore */ }
      recognitionRef.current = null;
    }
  }, []);

  /**
   * Create, configure, and start a fresh SpeechRecognition instance.
   * Guards: only runs when shouldRunRef AND isCapturingRef are both true.
   */
  const startInstance = useCallback((onFirstStart?: () => void) => {
    if (!shouldRunRef.current || !isCapturingRef.current) return;

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      callbacksRef.current.onError?.(
        'Speech recognition is not supported by this browser. Please use Chrome or Edge.'
      );
      return;
    }

    // Tear down any lingering instance first.
    destroyInstance();

    const recognition = new SpeechRecognitionCtor() as SpeechRecognitionInstance;
    recognition.lang            = 'en-US';
    recognition.continuous      = true;
    recognition.interimResults  = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (!connectedOnceRef.current) {
        connectedOnceRef.current = true;
        callbacksRef.current.onConnected?.();
      }
      onFirstStart?.();
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      // 'no-speech', 'aborted', and 'network' are expected/spurious — ignore them.
      if (event.error === 'no-speech' || event.error === 'aborted' || event.error === 'network') return;
      callbacksRef.current.onError?.(`Speech recognition error: ${event.error}`);
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      // Only auto-restart if we're still supposed to be capturing.
      if (shouldRunRef.current && isCapturingRef.current) {
        restartTimerRef.current = setTimeout(() => startInstance(), 200);
      }
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      // Extra safety guard: if we stopped capturing but a late result arrives
      // before onend fires, discard it.
      if (!isCapturingRef.current) return;

      let interimText = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text   = result[0].transcript;

        if (result.isFinal) {
          finalBufferRef.current = (finalBufferRef.current + ' ' + text).trim();
          interimBufferRef.current = '';
          callbacksRef.current.onFinal(finalBufferRef.current);
          resetSilenceTimer();
        } else {
          interimText += text;
        }
      }

      if (interimText) {
        const displayText = (finalBufferRef.current + ' ' + interimText).trim();
        interimBufferRef.current = interimText;
        callbacksRef.current.onInterim(displayText);
        resetSilenceTimer();
      }
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (err) {
      console.warn('[STT] recognition.start() threw:', err);
      recognitionRef.current = null;
      // Retry after a short delay.
      if (shouldRunRef.current && isCapturingRef.current) {
        restartTimerRef.current = setTimeout(() => startInstance(onFirstStart), 500);
      }
    }
  }, [destroyInstance, resetSilenceTimer]);

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Warms up the Web Speech API (requests mic permission) and marks the hook
   * as active. Does NOT begin recording — call startCapture() for that.
   *
   * Resolves once the browser has granted mic access (onstart fires).
   */
  const connect = useCallback(async (_token?: string): Promise<void> => {
    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      const err = 'Speech recognition is not supported by this browser. Please use Chrome or Edge.';
      callbacksRef.current.onError?.(err);
      throw new Error(err);
    }

    shouldRunRef.current     = true;
    isCapturingRef.current   = false;
    connectedOnceRef.current = false;

    // Do a one-shot warm-up start just to obtain mic permission.
    // We immediately stop it; startCapture() will do the real start.
    return new Promise<void>((resolve) => {
      const warmup = new SpeechRecognitionCtor() as SpeechRecognitionInstance;
      warmup.lang           = 'en-US';
      warmup.continuous     = false;
      warmup.interimResults = false;

      warmup.onstart = () => {
        connectedOnceRef.current = true;
        callbacksRef.current.onConnected?.();
        // Stop immediately — we only needed the permission grant.
        try { warmup.stop(); } catch { /* ignore */ }
        resolve();
      };

      warmup.onerror = (e: SpeechRecognitionErrorEvent) => {
        if (e.error === 'aborted' || e.error === 'no-speech') { resolve(); return; }
        callbacksRef.current.onError?.(`Mic permission error: ${e.error}`);
        resolve(); // resolve anyway so the caller isn't stuck
      };

      warmup.onend = () => resolve();

      try { warmup.start(); } catch { resolve(); }
    });
  }, []);

  /**
   * Begin capturing user speech. Starts a new SpeechRecognition instance.
   * Call this after AI audio has fully finished playing.
   */
  const startCapture = useCallback(() => {
    if (!shouldRunRef.current) return;
    isCapturingRef.current = true;
    // Clear any stale text from the previous turn before we start.
    clearSilenceTimer();
    finalBufferRef.current   = '';
    interimBufferRef.current = '';
    startInstance();
  }, [startInstance, clearSilenceTimer]);

  /**
   * Stop capturing user speech. Destroys the active recognition instance so
   * the browser records NO audio while the AI is speaking.
   * The silence timer is also cancelled to prevent stale submissions.
   */
  const stopCapture = useCallback(() => {
    isCapturingRef.current = false;
    clearSilenceTimer();
    finalBufferRef.current   = '';
    interimBufferRef.current = '';
    destroyInstance();
  }, [destroyInstance, clearSilenceTimer]);

  /**
   * Full teardown. Safe to call multiple times.
   */
  const disconnect = useCallback(() => {
    shouldRunRef.current   = false;
    isCapturingRef.current = false;
    clearSilenceTimer();
    finalBufferRef.current   = '';
    interimBufferRef.current = '';
    destroyInstance();
  }, [destroyInstance, clearSilenceTimer]);

  /** No-op — API compatibility with useDeepgramStream. */
  const sendAudio = useCallback((_pcm16Buffer: ArrayBuffer) => {
    // intentional no-op
  }, []);

  const isConnected = useCallback(
    () => shouldRunRef.current,
    [],
  );

  /**
   * Clear the text buffer and cancel the silence timer.
   */
  const resetBuffer = useCallback(() => {
    clearSilenceTimer();
    finalBufferRef.current   = '';
    interimBufferRef.current = '';
  }, [clearSilenceTimer]);

  return {
    connect,
    startCapture,
    stopCapture,
    sendAudio,
    disconnect,
    isConnected,
    resetBuffer,
  };
}
