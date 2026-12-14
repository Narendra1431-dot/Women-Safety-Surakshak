import { create } from 'zustand';
import { APP_CONFIG } from '@/constants/config';
import type { SOSTriggerMethod } from '@/types/emergency.types';

export interface SOSSendOutcome {
  sent: number;
  failed: number;
  error?: 'failed' | 'no_contacts' | 'draft_fallback' | 'airplane_mode' | null;
  message?: string;
}

interface SOSStore {
  isActive: boolean;
  countdown: number;
  isSending: boolean;
  lastOutcome: SOSSendOutcome | null;
  triggerMethod: SOSTriggerMethod | null;
  isSirenActive: boolean;
  isRecording: boolean;
  setActive: (active: boolean, method?: SOSTriggerMethod) => void;
  setCountdown: (count: number) => void;
  setSending: (sending: boolean) => void;
  setLastOutcome: (outcome: SOSSendOutcome | null) => void;
  setSirenActive: (active: boolean) => void;
  setRecording: (recording: boolean) => void;
  reset: () => void;
}

const initialState = {
  isActive: false,
  countdown: APP_CONFIG.SOS_COUNTDOWN_SECONDS,
  isSending: false,
  triggerMethod: null,
  isSirenActive: false,
  isRecording: false,
} as const;

export const useSOSStore = create<SOSStore>((set) => ({
  ...initialState,
  lastOutcome: null,
  setActive: (active, method): void =>
    set({
      isActive: active,
      triggerMethod: active ? (method ?? null) : null,
      countdown: active ? APP_CONFIG.SOS_COUNTDOWN_SECONDS : initialState.countdown,
    }),
  setCountdown: (countdown): void => set({ countdown }),
  setSending: (isSending): void => set({ isSending }),
  setLastOutcome: (lastOutcome): void => set({ lastOutcome }),
  setSirenActive: (isSirenActive): void => set({ isSirenActive }),
  setRecording: (isRecording): void => set({ isRecording }),
  reset: (): void => set({ ...initialState }),
}));
