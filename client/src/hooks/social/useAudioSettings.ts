import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AudioSettingsState {
  isGlobalMuted: boolean;
  setIsGlobalMuted: (isMuted: boolean) => void;
  toggleGlobalMute: () => void;
}

export const useAudioSettings = create<AudioSettingsState>()(
  persist(
    (set) => ({
      isGlobalMuted: true, // Initially muted as per request
      setIsGlobalMuted: (isMuted) => set({ isGlobalMuted: isMuted }),
      toggleGlobalMute: () => set((state) => ({ isGlobalMuted: !state.isGlobalMuted })),
    }),
    {
      name: 'audio-settings',
    }
  )
);
