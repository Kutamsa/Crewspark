/**
 * AudioManager singleton to manage global ringtones
 * Ensures only one audio instance plays at a time and handles browser autoplay restrictions.
 */
class AudioManager {
  private static instance: AudioManager;
  private audio: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private defaultUrl: string = '/sounds/ringtone.mp3'; // Fallback

  private constructor() {}

  public static getInstance(): AudioManager {
    if (!AudioManager.instance) {
      AudioManager.instance = new AudioManager();
    }
    return AudioManager.instance;
  }

  public setDefaultUrl(url: string) {
    this.defaultUrl = url;
  }

  /**
   * Play the ringtone from the given URL or the default URL
   * Will stop any currently playing ringtone first.
   */
  public async play(url?: string) {
    this.stopAndDestroy(); // ensure clean slate

    try {
      const playUrl = url || this.defaultUrl;
      this.currentUrl = playUrl;
      this.audio = new Audio(playUrl);
      this.audio.loop = true; // Ringtone loops until answered/timeout
      this.audio.volume = 1.0;

      // Play returns a promise which might reject due to Autoplay policies
      await this.audio.play();
      console.log('[AudioManager] Ringtone started playing successfully');
    } catch (error) {
      console.warn('[AudioManager] Failed to play ringtone (autoplay restricted?):', error);
      // Fallback: If autoplay fails, we can't easily force it without user interaction
    }
  }

  /**
   * Stop the ringtone and destroy the audio element
   */
  public stopAndDestroy() {
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
        this.audio.src = '';
        this.audio.remove();
      } catch (e) {
        console.error('[AudioManager] Error destroying audio:', e);
      } finally {
        this.audio = null;
        this.currentUrl = null;
      }
    }
  }

  public isPlaying(): boolean {
    return this.audio !== null && !this.audio.paused;
  }
}

export const globalAudioManager = AudioManager.getInstance();
