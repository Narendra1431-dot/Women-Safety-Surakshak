import { create } from 'zustand';
import { APP_CONFIG } from '@/constants/config';
import { STORAGE_KEYS } from '@/constants/storage';
import { recordingService, type PlaybackPolicy } from '@/services/recording/recording.service';
import { useSafetyStore } from '@/stores/safety.store';
import { useUserStore } from '@/stores/user.store';
import { useVoiceNotificationStore } from '@/stores/voice-notification.store';
import type { SOSActivationGesture } from '@/types/emergency.types';
import type { Language } from '@/types/user.types';
import { validateEmergencyDialTarget } from '@/utils/phone.utils';

export const SAFETY_SETTINGS_SCHEMA_VERSION = 2;

export interface ExtendedSafetySettings {
  schemaVersion: number;
  // SOS
  sosEnabled: boolean;
  configuredEmergencyNumber: string;
  emergencyNumberVerifiedByUser: boolean;
  sosActivationGesture: SOSActivationGesture;
  sosLocationSharingEnabled: boolean;
  autoDirectSmsEnabled: boolean;
  autoPrimaryCallEnabled: boolean;
  fallbackCallEnabled: boolean;
  fallbackContactId: string | null;
  callRetryPolicy: 'none' | 'single_retry';
  // Safe Journey
  safeJourneyEnabled: boolean;
  defaultJourneyDurationMinutes: number;
  stationaryAlertMinutes: number;
  autoJourneySummary: boolean;
  // Location
  locationSharingEnabled: boolean;
  locationUpdateFrequencySeconds: 15 | 30 | 60;
  // Recording
  recordingEnabled: boolean;
  recordingPlaybackPolicy: PlaybackPolicy;
  recordingCloudBackupConsent: boolean;
  evidenceProtectionDefault: boolean;
  // Fake Call
  fakeCallEnabled: boolean;
  defaultCallerName: string;
  fakeCallLanguage: Language;
  fakeCallVoiceProfile: 'mother' | 'sister' | 'friend';
  fakeCallSpeakerDefault: boolean;
  fakeCallAutoConversation: boolean;
  fakeCallRingtoneVolume: number;
  // Nearby Help
  nearbyHelpCategories: {
    police: boolean;
    hospital: boolean;
    fire_station: boolean;
    pharmacy: boolean;
  };
  nearbyHelpRadiusMeters: 2000 | 5000 | 10000 | 15000 | 20000;
  nearbyHelpAutoRefresh: boolean;
  // Privacy & Security
  appLockEnabled: boolean;
  biometricUnlockEnabled: boolean;
}

export const DEFAULT_EXTENDED_SAFETY_SETTINGS: ExtendedSafetySettings = {
  schemaVersion: SAFETY_SETTINGS_SCHEMA_VERSION,
  sosEnabled: true,
  configuredEmergencyNumber: APP_CONFIG.CONFIGURED_SOS_CALL_NUMBER,
  emergencyNumberVerifiedByUser: false,
  sosActivationGesture: 'triple_tap',
  sosLocationSharingEnabled: true,
  autoDirectSmsEnabled: true,
  autoPrimaryCallEnabled: true,
  fallbackCallEnabled: false,
  fallbackContactId: null,
  callRetryPolicy: 'none',
  safeJourneyEnabled: true,
  defaultJourneyDurationMinutes: 60,
  stationaryAlertMinutes: 5,
  autoJourneySummary: true,
  locationSharingEnabled: true,
  locationUpdateFrequencySeconds: 30,
  recordingEnabled: true,
  recordingPlaybackPolicy: 'stop_on_leave',
  recordingCloudBackupConsent: false,
  evidenceProtectionDefault: false,
  fakeCallEnabled: true,
  defaultCallerName: 'Maa',
  fakeCallLanguage: 'en',
  fakeCallVoiceProfile: 'mother',
  fakeCallSpeakerDefault: true,
  fakeCallAutoConversation: true,
  fakeCallRingtoneVolume: 0.95,
  nearbyHelpCategories: {
    police: true,
    hospital: true,
    fire_station: true,
    pharmacy: true,
  },
  nearbyHelpRadiusMeters: 10000,
  nearbyHelpAutoRefresh: true,
  appLockEnabled: false,
  biometricUnlockEnabled: false,
};

export function migrateSafetySettings(raw: unknown): ExtendedSafetySettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_EXTENDED_SAFETY_SETTINGS };
  }
  const parsed = raw as Partial<ExtendedSafetySettings>;
  const duration =
    typeof parsed.defaultJourneyDurationMinutes === 'number' &&
    parsed.defaultJourneyDurationMinutes >= 10 &&
    parsed.defaultJourneyDurationMinutes <= 480
      ? parsed.defaultJourneyDurationMinutes
      : 60;
  const stationaryMins =
    typeof parsed.stationaryAlertMinutes === 'number' &&
    parsed.stationaryAlertMinutes >= 2 &&
    parsed.stationaryAlertMinutes <= 30
      ? parsed.stationaryAlertMinutes
      : 5;

  return {
    schemaVersion: SAFETY_SETTINGS_SCHEMA_VERSION,
    sosEnabled: typeof parsed.sosEnabled === 'boolean' ? parsed.sosEnabled : true,
    configuredEmergencyNumber:
      typeof parsed.configuredEmergencyNumber === 'string' && parsed.configuredEmergencyNumber.trim()
        ? parsed.configuredEmergencyNumber.trim()
        : APP_CONFIG.CONFIGURED_SOS_CALL_NUMBER,
    emergencyNumberVerifiedByUser:
      typeof parsed.emergencyNumberVerifiedByUser === 'boolean'
        ? parsed.emergencyNumberVerifiedByUser
        : false,
    sosActivationGesture:
      parsed.sosActivationGesture === 'triple_tap' ||
      parsed.sosActivationGesture === 'long_press' ||
      parsed.sosActivationGesture === 'instant'
        ? parsed.sosActivationGesture
        : 'triple_tap',
    sosLocationSharingEnabled:
      typeof parsed.sosLocationSharingEnabled === 'boolean'
        ? parsed.sosLocationSharingEnabled
        : true,
    autoDirectSmsEnabled:
      typeof parsed.autoDirectSmsEnabled === 'boolean' ? parsed.autoDirectSmsEnabled : true,
    autoPrimaryCallEnabled:
      typeof parsed.autoPrimaryCallEnabled === 'boolean' ? parsed.autoPrimaryCallEnabled : true,
    fallbackCallEnabled:
      typeof parsed.fallbackCallEnabled === 'boolean' ? parsed.fallbackCallEnabled : false,
    fallbackContactId:
      typeof parsed.fallbackContactId === 'string' ? parsed.fallbackContactId : null,
    callRetryPolicy: parsed.callRetryPolicy === 'single_retry' ? 'single_retry' : 'none',
    safeJourneyEnabled:
      typeof parsed.safeJourneyEnabled === 'boolean' ? parsed.safeJourneyEnabled : true,
    defaultJourneyDurationMinutes: duration,
    stationaryAlertMinutes: stationaryMins,
    autoJourneySummary:
      typeof parsed.autoJourneySummary === 'boolean' ? parsed.autoJourneySummary : true,
    locationSharingEnabled:
      typeof parsed.locationSharingEnabled === 'boolean' ? parsed.locationSharingEnabled : true,
    locationUpdateFrequencySeconds:
      parsed.locationUpdateFrequencySeconds === 15 ||
      parsed.locationUpdateFrequencySeconds === 30 ||
      parsed.locationUpdateFrequencySeconds === 60
        ? parsed.locationUpdateFrequencySeconds
        : 30,
    recordingEnabled:
      typeof parsed.recordingEnabled === 'boolean' ? parsed.recordingEnabled : true,
    recordingPlaybackPolicy:
      parsed.recordingPlaybackPolicy === 'continue' ? 'continue' : 'stop_on_leave',
    recordingCloudBackupConsent:
      typeof parsed.recordingCloudBackupConsent === 'boolean'
        ? parsed.recordingCloudBackupConsent
        : false,
    evidenceProtectionDefault:
      typeof parsed.evidenceProtectionDefault === 'boolean'
        ? parsed.evidenceProtectionDefault
        : false,
    fakeCallEnabled:
      typeof parsed.fakeCallEnabled === 'boolean' ? parsed.fakeCallEnabled : true,
    defaultCallerName:
      typeof parsed.defaultCallerName === 'string' && parsed.defaultCallerName.trim()
        ? parsed.defaultCallerName.trim()
        : 'Maa',
    fakeCallLanguage:
      parsed.fakeCallLanguage === 'en' ||
      parsed.fakeCallLanguage === 'te' ||
      parsed.fakeCallLanguage === 'hi' ||
      parsed.fakeCallLanguage === 'mr'
        ? parsed.fakeCallLanguage
        : 'en',
    fakeCallVoiceProfile:
      parsed.fakeCallVoiceProfile === 'mother' ||
      parsed.fakeCallVoiceProfile === 'sister' ||
      parsed.fakeCallVoiceProfile === 'friend'
        ? parsed.fakeCallVoiceProfile
        : 'mother',
    fakeCallSpeakerDefault:
      typeof parsed.fakeCallSpeakerDefault === 'boolean' ? parsed.fakeCallSpeakerDefault : true,
    fakeCallAutoConversation:
      typeof parsed.fakeCallAutoConversation === 'boolean' ? parsed.fakeCallAutoConversation : true,
    fakeCallRingtoneVolume:
      typeof parsed.fakeCallRingtoneVolume === 'number' &&
      parsed.fakeCallRingtoneVolume >= 0 &&
      parsed.fakeCallRingtoneVolume <= 1
        ? parsed.fakeCallRingtoneVolume
        : 0.95,
    nearbyHelpCategories: {
      police: parsed.nearbyHelpCategories?.police ?? true,
      hospital: parsed.nearbyHelpCategories?.hospital ?? true,
      fire_station: parsed.nearbyHelpCategories?.fire_station ?? true,
      pharmacy: parsed.nearbyHelpCategories?.pharmacy ?? true,
    },
    nearbyHelpRadiusMeters:
      parsed.nearbyHelpRadiusMeters === 2000 ||
      parsed.nearbyHelpRadiusMeters === 5000 ||
      parsed.nearbyHelpRadiusMeters === 10000 ||
      parsed.nearbyHelpRadiusMeters === 15000 ||
      parsed.nearbyHelpRadiusMeters === 20000
        ? parsed.nearbyHelpRadiusMeters
        : 5000,
    nearbyHelpAutoRefresh:
      typeof parsed.nearbyHelpAutoRefresh === 'boolean' ? parsed.nearbyHelpAutoRefresh : true,
    appLockEnabled:
      typeof parsed.appLockEnabled === 'boolean' ? parsed.appLockEnabled : false,
    biometricUnlockEnabled:
      typeof parsed.biometricUnlockEnabled === 'boolean' ? parsed.biometricUnlockEnabled : false,
  };
}

function loadExtendedSettings(): ExtendedSafetySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SAFETY_SETTINGS_EXTENDED);
    if (!raw) return { ...DEFAULT_EXTENDED_SAFETY_SETTINGS };
    const migrated = migrateSafetySettings(JSON.parse(raw));
    localStorage.setItem(
      STORAGE_KEYS.SAFETY_SETTINGS_SCHEMA_VERSION,
      String(SAFETY_SETTINGS_SCHEMA_VERSION),
    );
    return migrated;
  } catch {
    return { ...DEFAULT_EXTENDED_SAFETY_SETTINGS };
  }
}

function persistExtendedSettings(settings: ExtendedSafetySettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SAFETY_SETTINGS_EXTENDED, JSON.stringify(settings));
    localStorage.setItem(
      STORAGE_KEYS.SAFETY_SETTINGS_SCHEMA_VERSION,
      String(SAFETY_SETTINGS_SCHEMA_VERSION),
    );
  } catch {
    // ignore storage quota errors
  }
}

interface SafetySettingsStore extends ExtendedSafetySettings {
  updateSettings: (patch: Partial<ExtendedSafetySettings>) => void;
  setConfiguredEmergencyNumber: (
    rawNumber: string,
    verified?: boolean,
  ) => { valid: boolean; warning?: string; reason?: string };
  verifyConfiguredEmergencyNumber: () => void;
  exportUserDataJson: () => string;
  deleteAllLocalUserData: () => void;
  resetToDefaults: () => void;
}

export const useSafetySettingsStore = create<SafetySettingsStore>((set, get) => ({
  ...loadExtendedSettings(),

  updateSettings: (patch) => {
    const next = migrateSafetySettings({ ...get(), ...patch });
    set(next);
    persistExtendedSettings(next);

    if (patch.recordingPlaybackPolicy) {
      recordingService.setPlaybackPolicy(patch.recordingPlaybackPolicy);
    }
    if (typeof patch.stationaryAlertMinutes === 'number') {
      useSafetyStore.getState().updateCheckInConfig({
        stationaryThresholdMs: patch.stationaryAlertMinutes * 60_000,
      });
    }
    if (typeof patch.locationSharingEnabled === 'boolean') {
      useSafetyStore.getState().updateCheckInConfig({
        locationSharingEnabled: patch.locationSharingEnabled,
      });
    }
  },

  setConfiguredEmergencyNumber: (rawNumber, verified = false) => {
    const trimmed = rawNumber.trim();
    const validation = validateEmergencyDialTarget(trimmed);
    if (!validation.valid) {
      return { valid: false, reason: validation.reason };
    }
    // Preserve exact digits without silently truncating
    const next = migrateSafetySettings({
      ...get(),
      configuredEmergencyNumber: trimmed,
      emergencyNumberVerifiedByUser:
        verified && validation.formatCategory !== 'non_standard_configured' ? true : verified,
    });
    set(next);
    persistExtendedSettings(next);
    return { valid: true, warning: validation.warning };
  },

  verifyConfiguredEmergencyNumber: () => {
    const next = migrateSafetySettings({
      ...get(),
      emergencyNumberVerifiedByUser: true,
    });
    set(next);
    persistExtendedSettings(next);
  },

  exportUserDataJson: () => {
    const settings = migrateSafetySettings(get());
    const safety = useSafetyStore.getState();
    const voice = useVoiceNotificationStore.getState();
    const contacts = useUserStore
      .getState()
      .emergencyContacts.filter((c) => !c.isPredefined);

    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: SAFETY_SETTINGS_SCHEMA_VERSION,
      safetySettings: settings,
      voiceSettings: {
        enabled: voice.enabled,
        muted: voice.muted,
        language: voice.language,
        speechRate: voice.speechRate,
        categories: voice.categories,
      },
      emergencyContacts: contacts,
      recordingsMetadata: safety.recordings.map((r) => ({
        id: r.id,
        filename: r.filename,
        createdAt: r.createdAt,
        durationSeconds: r.durationSeconds,
        sizeBytes: r.sizeBytes,
        protectionStatus: r.protectionStatus,
        uploadStatus: r.uploadStatus,
      })),
      smsHistoryCount: safety.smsHistory.length,
    };
    return JSON.stringify(payload, null, 2);
  },

  deleteAllLocalUserData: () => {
    try {
      for (const key of Object.values(STORAGE_KEYS)) {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
    useSafetyStore.setState({
      smsHistory: [],
      recordings: [],
      customSosTemplate: '',
    });
    useUserStore.getState().setEmergencyContacts([]);
    useVoiceNotificationStore.getState().resetSettings();
    const defaults = { ...DEFAULT_EXTENDED_SAFETY_SETTINGS };
    set(defaults);
    persistExtendedSettings(defaults);
  },

  resetToDefaults: () => {
    const defaults = { ...DEFAULT_EXTENDED_SAFETY_SETTINGS };
    set(defaults);
    persistExtendedSettings(defaults);
    useVoiceNotificationStore.getState().resetSettings();
    recordingService.setPlaybackPolicy('stop_on_leave');
  },
}));
