import { create } from 'zustand';
import { STORAGE_KEYS } from '@/constants/storage';
import type { Language } from '@/types/user.types';

export type VoiceCategory =
  | 'emergency'
  | 'safeJourney'
  | 'unsafeZone'
  | 'recording'
  | 'batteryAndPermissions';

export interface VoiceNotificationSettings {
  enabled: boolean;
  muted: boolean;
  emergencyOverrideWhenMuted: boolean;
  language: Language | 'auto';
  speechRate: number;
  volume: number;
  selectedVoice: string;
  categories: Record<VoiceCategory, boolean>;
}

export interface VoiceAnnouncementLog {
  id: string;
  dedupeKey: string;
  category: VoiceCategory;
  priority: 'critical' | 'high' | 'normal' | 'low';
  language: Language;
  text: string;
  timestamp: number;
  status: 'spoken' | 'queued' | 'skipped_muted' | 'skipped_disabled' | 'skipped_dedupe' | 'error';
  error?: string;
}

export const DEFAULT_VOICE_NOTIFICATION_SETTINGS: VoiceNotificationSettings = {
  enabled: true,
  muted: false,
  emergencyOverrideWhenMuted: false,
  language: 'auto',
  speechRate: 1.0,
  volume: 1.0,
  selectedVoice: '',
  categories: {
    emergency: true,
    safeJourney: true,
    unsafeZone: true,
    recording: true,
    batteryAndPermissions: true,
  },
};

function readVoiceSettings(): VoiceNotificationSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VOICE_NOTIFICATION_SETTINGS);
    if (!raw) return DEFAULT_VOICE_NOTIFICATION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<VoiceNotificationSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      emergencyOverrideWhenMuted:
        typeof parsed.emergencyOverrideWhenMuted === 'boolean'
          ? parsed.emergencyOverrideWhenMuted
          : false,
      language:
        parsed.language === 'en' ||
        parsed.language === 'te' ||
        parsed.language === 'hi' ||
        parsed.language === 'mr' ||
        parsed.language === 'auto'
          ? parsed.language
          : 'auto',
      speechRate:
        typeof parsed.speechRate === 'number' && Number.isFinite(parsed.speechRate)
          ? Math.min(1.5, Math.max(0.7, parsed.speechRate))
          : 1.0,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.min(1.0, Math.max(0.2, parsed.volume))
          : 1.0,
      selectedVoice: typeof parsed.selectedVoice === 'string' ? parsed.selectedVoice : '',
      categories: {
        emergency: parsed.categories?.emergency ?? true,
        safeJourney: parsed.categories?.safeJourney ?? true,
        unsafeZone: parsed.categories?.unsafeZone ?? true,
        recording: parsed.categories?.recording ?? true,
        batteryAndPermissions: parsed.categories?.batteryAndPermissions ?? true,
      },
    };
  } catch {
    return DEFAULT_VOICE_NOTIFICATION_SETTINGS;
  }
}

function writeVoiceSettings(settings: VoiceNotificationSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.VOICE_NOTIFICATION_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

interface VoiceNotificationStore extends VoiceNotificationSettings {
  isSpeaking: boolean;
  ttsAvailable: boolean | null;
  lastError: string | null;
  recentLogs: VoiceAnnouncementLog[];

  setEnabled: (enabled: boolean) => void;
  setMuted: (muted: boolean) => void;
  setEmergencyOverrideWhenMuted: (override: boolean) => void;
  setLanguage: (language: Language | 'auto') => void;
  setSpeechRate: (rate: number) => void;
  setVolume: (volume: number) => void;
  setSelectedVoice: (voice: string) => void;
  setCategoryEnabled: (category: VoiceCategory, enabled: boolean) => void;
  setRuntimeState: (patch: {
    isSpeaking?: boolean;
    ttsAvailable?: boolean | null;
    lastError?: string | null;
  }) => void;
  appendLog: (entry: VoiceAnnouncementLog) => void;
  resetSettings: () => void;
}

function extractSettings(s: VoiceNotificationStore): VoiceNotificationSettings {
  return {
    enabled: s.enabled,
    muted: s.muted,
    emergencyOverrideWhenMuted: s.emergencyOverrideWhenMuted,
    language: s.language,
    speechRate: s.speechRate,
    volume: s.volume,
    selectedVoice: s.selectedVoice,
    categories: s.categories,
  };
}

export const useVoiceNotificationStore = create<VoiceNotificationStore>((set, get) => ({
  ...readVoiceSettings(),
  isSpeaking: false,
  ttsAvailable: null,
  lastError: null,
  recentLogs: [],

  setEnabled: (enabled) => {
    set({ enabled });
    writeVoiceSettings(extractSettings(get()));
  },

  setMuted: (muted) => {
    set({ muted });
    writeVoiceSettings(extractSettings(get()));
  },

  setEmergencyOverrideWhenMuted: (emergencyOverrideWhenMuted) => {
    set({ emergencyOverrideWhenMuted });
    writeVoiceSettings(extractSettings(get()));
  },

  setLanguage: (language) => {
    set({ language });
    writeVoiceSettings(extractSettings(get()));
  },

  setSpeechRate: (rate) => {
    const clamped = Math.min(1.5, Math.max(0.7, Number(rate.toFixed(2))));
    set({ speechRate: clamped });
    writeVoiceSettings(extractSettings(get()));
  },

  setVolume: (volume) => {
    const clamped = Math.min(1.0, Math.max(0.2, Number(volume.toFixed(2))));
    set({ volume: clamped });
    writeVoiceSettings(extractSettings(get()));
  },

  setSelectedVoice: (selectedVoice) => {
    set({ selectedVoice });
    writeVoiceSettings(extractSettings(get()));
  },

  setCategoryEnabled: (category, enabled) => {
    const nextCategories = { ...get().categories, [category]: enabled };
    set({ categories: nextCategories });
    writeVoiceSettings(extractSettings(get()));
  },

  setRuntimeState: (patch) => set(patch),

  appendLog: (entry) =>
    set((s) => ({
      recentLogs: [entry, ...s.recentLogs].slice(0, 30),
    })),

  resetSettings: () => {
    set({ ...DEFAULT_VOICE_NOTIFICATION_SETTINGS, lastError: null });
    writeVoiceSettings(DEFAULT_VOICE_NOTIFICATION_SETTINGS);
  },
}));
