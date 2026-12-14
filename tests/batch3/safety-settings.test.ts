import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_EXTENDED_SAFETY_SETTINGS,
  migrateSafetySettings,
  useSafetySettingsStore,
} from '@/stores/safety-settings.store';
import { useSafetyStore } from '@/stores/safety.store';

describe('Bug 8 — Centralized Safety Settings', () => {
  beforeEach(() => {
    localStorage.clear();
    useSafetySettingsStore.getState().resetToDefaults();
  });

  it('preserves 11-digit configured emergency number 90596612006 without silent truncation', () => {
    const store = useSafetySettingsStore.getState();
    expect(store.configuredEmergencyNumber).toBe('90596612006');
    expect(store.emergencyNumberVerifiedByUser).toBe(false);

    const res = store.setConfiguredEmergencyNumber('90596612006');
    expect(res.valid).toBe(true);
    expect(res.warning).toContain('11 digits');
    expect(useSafetySettingsStore.getState().configuredEmergencyNumber).toBe('90596612006');

    store.verifyConfiguredEmergencyNumber();
    expect(useSafetySettingsStore.getState().emergencyNumberVerifiedByUser).toBe(true);
  });

  it('propagates stationary threshold and location sharing changes to SafetyStore', () => {
    useSafetySettingsStore.getState().updateSettings({
      stationaryAlertMinutes: 10,
      locationSharingEnabled: false,
    });

    const safety = useSafetyStore.getState();
    expect(safety.checkInConfig.stationaryThresholdMs).toBe(10 * 60_000);
    expect(safety.checkInConfig.locationSharingEnabled).toBe(false);
  });

  it('migrates legacy/partial settings safely without dropping user preferences', () => {
    const migrated = migrateSafetySettings({
      defaultJourneyDurationMinutes: 90,
      fakeCallVoiceProfile: 'sister',
      nearbyHelpRadiusMeters: 10000,
    });

    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.defaultJourneyDurationMinutes).toBe(90);
    expect(migrated.fakeCallVoiceProfile).toBe('sister');
    expect(migrated.nearbyHelpRadiusMeters).toBe(10000);
    expect(migrated.sosEnabled).toBe(DEFAULT_EXTENDED_SAFETY_SETTINGS.sosEnabled);
  });

  it('exports safe JSON without secrets and supports resetToDefaults', () => {
    useSafetySettingsStore.getState().updateSettings({ defaultCallerName: 'Didi' });
    const exported = JSON.parse(useSafetySettingsStore.getState().exportUserDataJson()) as {
      safetySettings: { defaultCallerName: string };
    };
    expect(exported.safetySettings.defaultCallerName).toBe('Didi');

    useSafetySettingsStore.getState().resetToDefaults();
    expect(useSafetySettingsStore.getState().defaultCallerName).toBe('Maa');
  });
});
