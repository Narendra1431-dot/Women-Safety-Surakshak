import { create } from 'zustand';
import { APP_CONFIG } from '@/constants/config';
import { STORAGE_KEYS } from '@/constants/storage';
import type {
  SMSDeliveryStatus,
  SOSActivationGesture,
  SOSEventRecord,
  SOSTriggerMethod,
} from '@/types/emergency.types';

export interface SOSSendOutcome {
  sent: number;
  failed: number;
  smsStatus?: SMSDeliveryStatus;
  smsComposerUrl?: string;
  primaryContactName?: string;
  primaryContactPhone?: string;
  smsRecordId?: string;
  error?: 'failed' | 'no_contacts' | 'draft_fallback' | 'airplane_mode' | 'duplicate_blocked' | null;
  message?: string;
}

function readGesture(): SOSActivationGesture {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SOS_ACTIVATION_GESTURE);
    if (raw === 'triple_tap' || raw === 'long_press' || raw === 'instant') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'triple_tap';
}

function readSosEvents(): SOSEventRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SOS_EVENTS_HISTORY);
    if (!raw) return [];
    return JSON.parse(raw) as SOSEventRecord[];
  } catch {
    return [];
  }
}

function persistSosEvents(events: SOSEventRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SOS_EVENTS_HISTORY, JSON.stringify(events.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

interface SOSStore {
  isActive: boolean;
  countdown: number;
  isSending: boolean;
  lastOutcome: SOSSendOutcome | null;
  triggerMethod: SOSTriggerMethod | null;
  isSirenActive: boolean;
  isRecording: boolean;
  activationGesture: SOSActivationGesture;
  lastTriggeredAt: number | null;
  cooldownUntil: number | null;
  sosEvents: SOSEventRecord[];
  setActive: (active: boolean, method?: SOSTriggerMethod) => boolean;
  setCountdown: (count: number) => void;
  setSending: (sending: boolean) => void;
  setLastOutcome: (outcome: SOSSendOutcome | null) => void;
  setSirenActive: (active: boolean) => void;
  setRecording: (recording: boolean) => void;
  setActivationGesture: (gesture: SOSActivationGesture) => void;
  addSosEvent: (event: Omit<SOSEventRecord, 'id' | 'timestamp'>) => SOSEventRecord;
  updateSosEvent: (id: string, patch: Partial<SOSEventRecord>) => void;
  startCooldown: () => void;
  clearCooldown: () => void;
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

export const useSOSStore = create<SOSStore>((set, get) => ({
  ...initialState,
  lastOutcome: null,
  activationGesture: readGesture(),
  lastTriggeredAt: null,
  cooldownUntil: null,
  sosEvents: readSosEvents(),

  setActive: (active, method): boolean => {
    const now = Date.now();
    if (active) {
      const state = get();
      // Duplicate-trigger prevention: block if already active, sending, or in cooldown window
      if (state.isActive || state.isSending) {
        return false;
      }
      if (state.cooldownUntil && now < state.cooldownUntil) {
        return false;
      }
      set({
        isActive: true,
        triggerMethod: method ?? null,
        countdown: APP_CONFIG.SOS_COUNTDOWN_SECONDS,
        lastTriggeredAt: now,
      });
      return true;
    }

    set({
      isActive: false,
      triggerMethod: null,
      countdown: initialState.countdown,
    });
    return true;
  },

  setCountdown: (countdown): void => set({ countdown }),
  setSending: (isSending): void => set({ isSending }),
  setLastOutcome: (lastOutcome): void => set({ lastOutcome }),
  setSirenActive: (isSirenActive): void => set({ isSirenActive }),
  setRecording: (isRecording): void => set({ isRecording }),

  setActivationGesture: (activationGesture): void => {
    try {
      localStorage.setItem(STORAGE_KEYS.SOS_ACTIVATION_GESTURE, activationGesture);
    } catch {
      // ignore storage errors
    }
    set({ activationGesture });
  },

  addSosEvent: (event): SOSEventRecord => {
    const created: SOSEventRecord = {
      ...event,
      id: `sos_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    const next = [created, ...get().sosEvents].slice(0, 50);
    persistSosEvents(next);
    set({ sosEvents: next });
    return created;
  },

  updateSosEvent: (id, patch): void => {
    const next = get().sosEvents.map((e) => (e.id === id ? { ...e, ...patch } : e));
    persistSosEvents(next);
    set({ sosEvents: next });
  },

  startCooldown: (): void =>
    set({ cooldownUntil: Date.now() + APP_CONFIG.SOS_DUPLICATE_COOLDOWN_MS }),

  clearCooldown: (): void => set({ cooldownUntil: null }),

  reset: (): void =>
    set({
      ...initialState,
      lastTriggeredAt: null,
      cooldownUntil: null,
    }),
}));
