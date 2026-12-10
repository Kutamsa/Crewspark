/**
 * Frontend Turn Manager
 * 
 * Manages turn state, audio playback, and microphone gating
 */

export enum FrontendTurnState {
    IDLE = 'IDLE',
    LISTENING = 'LISTENING',
    PROCESSING = 'PROCESSING',
    AI_SPEAKING = 'AI_SPEAKING',
    COMPLETED = 'COMPLETED'
}

export interface AudioChunk {
    turnId: string;
    sequence: number;
    base64: string;
    timestamp: number;
}

export class FrontendTurnManager {
    private currentTurnId: string | null = null;
    private state: FrontendTurnState = FrontendTurnState.IDLE;
    private audioQueue: AudioChunk[] = [];
    private isPlayingAudio: boolean = false;
    private audioContext: AudioContext | null = null;
    private currentAudio: HTMLAudioElement | null = null;
    private onStateChange?: (state: FrontendTurnState) => void;
    private onAudioEnd?: () => void;

    constructor(
        onStateChange?: (state: FrontendTurnState) => void,
        onAudioEnd?: () => void
    ) {
        this.onStateChange = onStateChange;
        this.onAudioEnd = onAudioEnd;
    }

    /**
     * Start a new turn
     */
    startTurn(turnId: string): void {
        if (this.currentTurnId && this.state !== FrontendTurnState.IDLE) {
            console.warn(`[TURN_WARN] Starting new turn ${turnId} while ${this.currentTurnId} is ${this.state}`);
            this.abortTurn();
        }

        this.currentTurnId = turnId;
        this.setState(FrontendTurnState.LISTENING);
        console.log(`[TURN_START] ${turnId}`);
    }

    /**
     * Transition to processing state
     */
    setProcessing(): void {
        this.setState(FrontendTurnState.PROCESSING);
    }

    /**
     * Add audio chunk to queue
     */
    addAudioChunk(chunk: AudioChunk): void {
        // Ignore chunks from stale turns
        if (chunk.turnId !== this.currentTurnId) {
            console.warn(`[AUDIO_STALE] Ignoring chunk from turn ${chunk.turnId}, current is ${this.currentTurnId}`);
            return;
        }

        this.audioQueue.push(chunk);
        console.log(`[AUDIO_QUEUE] Added chunk ${chunk.sequence} for turn ${chunk.turnId} | Queue size: ${this.audioQueue.length}`);

        // Start playback if not already playing
        if (!this.isPlayingAudio && this.audioQueue.length > 0) {
            this.setState(FrontendTurnState.AI_SPEAKING);
            this.playNextChunk();
        }
    }

    /**
     * Play next audio chunk in queue
     */
    private async playNextChunk(): Promise<void> {
        if (this.audioQueue.length === 0) {
            this.isPlayingAudio = false;

            // Check if we're done with the turn
            if (this.state === FrontendTurnState.AI_SPEAKING) {
                console.log(`[AUDIO_QUEUE_EMPTY] Waiting for more chunks...`);
            }
            return;
        }

        this.isPlayingAudio = true;

        const chunk = this.audioQueue.shift()!;

        // Double-check this chunk is still relevant
        if (chunk.turnId !== this.currentTurnId) {
            console.warn(`[AUDIO_SKIP] Skipping stale chunk from turn ${chunk.turnId}`);
            this.isPlayingAudio = false;
            this.playNextChunk();
            return;
        }

        try {
            // Warmup AudioContext on first use
            if (!this.audioContext) {
                this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
            }

            // Resume AudioContext if suspended (required by some browsers)
            if (this.audioContext.state === 'suspended') {
                await this.audioContext.resume();
            }

            // Create audio element
            const audioBlob = await fetch(`data:audio/mpeg;base64,${chunk.base64}`).then(res => res.blob());
            const url = URL.createObjectURL(audioBlob);
            const audio = new Audio(url);

            this.currentAudio = audio;

            console.log(`[AUDIO_PLAY] Chunk ${chunk.sequence} for turn ${chunk.turnId}`);

            // Play audio
            await new Promise<void>((resolve, reject) => {
                audio.onended = () => {
                    URL.revokeObjectURL(url);
                    this.currentAudio = null;
                    resolve();
                };

                audio.onerror = (e) => {
                    URL.revokeObjectURL(url);
                    this.currentAudio = null;
                    console.error(`[AUDIO_ERROR] Failed to play chunk ${chunk.sequence}:`, e);
                    reject(e);
                };

                audio.play().catch(reject);
            });

            // Play next chunk
            this.isPlayingAudio = false;
            this.playNextChunk();

        } catch (error) {
            console.error(`[AUDIO_ERROR] Playback failed:`, error);
            this.isPlayingAudio = false;
            this.playNextChunk();
        }
    }

    /**
     * Handle stream end
     */
    handleStreamEnd(turnId: string): void {
        if (turnId !== this.currentTurnId) {
            console.warn(`[STREAM_END_MISMATCH] Received end for ${turnId}, current is ${this.currentTurnId}`);
            return;
        }

        console.log(`[STREAM_END] ${turnId} | Remaining chunks: ${this.audioQueue.length}`);

        // Wait for audio queue to finish
        this.waitForAudioComplete();
    }

    /**
     * Wait for all audio to finish playing
     */
    private waitForAudioComplete(): void {
        const checkInterval = setInterval(() => {
            if (!this.isPlayingAudio && this.audioQueue.length === 0) {
                clearInterval(checkInterval);
                console.log(`[AUDIO_END] All audio completed for turn ${this.currentTurnId}`);

                // Notify that audio has ended
                if (this.onAudioEnd) {
                    this.onAudioEnd();
                }

                // Complete turn
                this.completeTurn();
            }
        }, 100);
    }

    /**
     * Complete current turn
     */
    private completeTurn(): void {
        console.log(`[TURN_COMPLETE] ${this.currentTurnId}`);
        this.setState(FrontendTurnState.COMPLETED);

        // Reset to idle after a brief delay
        setTimeout(() => {
            if (this.state === FrontendTurnState.COMPLETED) {
                this.setState(FrontendTurnState.IDLE);
                this.currentTurnId = null;
            }
        }, 100);
    }

    /**
     * Abort current turn
     */
    abortTurn(): void {
        console.log(`[TURN_ABORT] ${this.currentTurnId}`);

        // Stop current audio
        if (this.currentAudio) {
            this.currentAudio.pause();
            this.currentAudio = null;
        }

        // Clear queue
        this.audioQueue = [];
        this.isPlayingAudio = false;

        // Reset state
        this.setState(FrontendTurnState.IDLE);
        this.currentTurnId = null;
    }

    /**
     * Set state and notify listeners
     */
    private setState(newState: FrontendTurnState): void {
        const oldState = this.state;
        this.state = newState;

        console.log(`[STATE_TRANSITION] ${oldState} → ${newState}`);

        if (this.onStateChange) {
            this.onStateChange(newState);
        }
    }

    /**
     * Get current state
     */
    getState(): FrontendTurnState {
        return this.state;
    }

    /**
     * Get current turn ID
     */
    getCurrentTurnId(): string | null {
        return this.currentTurnId;
    }

    /**
     * Check if microphone should be disabled
     */
    shouldDisableMic(): boolean {
        return this.state === FrontendTurnState.PROCESSING ||
            this.state === FrontendTurnState.AI_SPEAKING;
    }

    /**
     * Get metrics
     */
    getMetrics(): any {
        return {
            currentTurnId: this.currentTurnId,
            state: this.state,
            queuedChunks: this.audioQueue.length,
            isPlayingAudio: this.isPlayingAudio
        };
    }
}
