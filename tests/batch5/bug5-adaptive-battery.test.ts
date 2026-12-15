import { beforeEach, describe, expect, it } from 'vitest';
import {
  BATTERY_THRESHOLDS,
  evaluateBatteryProfile,
  getResourcePolicy,
  sanitizeBatteryPercent,
} from '@/services/battery/battery-policy';
import { useBatteryStore } from '@/stores/battery.store';

describe('BUG 5 — Smart Adaptive Battery Management & SOS Priority', () => {
  beforeEach(() => {
    useBatteryStore.getState().disposeBatteryMonitor();
    useBatteryStore.setState({
      levelPercent: null,
      isCharging: false,
      isPowerSaveMode: false,
      sosActive: false,
      profile: 'normal',
      policy: getResourcePolicy('normal'),
      supported: false,
      initialized: false,
      lastTransitionAt: 0,
    });
  });

  it('evaluates centralized 80%, 30%, and 15% thresholds and sanitizes invalid levels', () => {
    expect(BATTERY_THRESHOLDS.NORMAL_MIN_PERCENT).toBe(81);
    expect(BATTERY_THRESHOLDS.ADAPTIVE_MIN_PERCENT).toBe(31);
    expect(BATTERY_THRESHOLDS.SAVER_MIN_PERCENT).toBe(16);
    expect(BATTERY_THRESHOLDS.CRITICAL_MAX_PERCENT).toBe(15);

    expect(sanitizeBatteryPercent(-5)).toBeNull();
    expect(sanitizeBatteryPercent(150)).toBeNull();
    expect(sanitizeBatteryPercent(Number.NaN)).toBeNull();
    expect(sanitizeBatteryPercent(80.4)).toBe(80);

    const cases: Array<[number | null, string]> = [
      [100, 'normal'],
      [81, 'normal'],
      [80, 'adaptive'],
      [79, 'adaptive'],
      [31, 'adaptive'],
      [30, 'battery_saver'],
      [29, 'battery_saver'],
      [16, 'battery_saver'],
      [15, 'critical_battery_saver'],
      [14, 'critical_battery_saver'],
      [1, 'critical_battery_saver'],
      [0, 'critical_battery_saver'],
      [null, 'normal'],
    ];

    for (const [level, expected] of cases) {
      expect(
        evaluateBatteryProfile({
          levelPercent: level,
          isCharging: false,
          isPowerSaveMode: false,
          sosActive: false,
        }),
      ).toBe(expected);
    }
  });

  it('applies hysteresis when discharging and recovers immediately when charging', () => {
    // Discharging at 30% -> battery_saver; slight bounce to 31% stays battery_saver; 34% recovers to adaptive
    expect(
      evaluateBatteryProfile(
        { levelPercent: 31, isCharging: false, isPowerSaveMode: false, sosActive: false },
        'battery_saver',
      ),
    ).toBe('battery_saver');
    expect(
      evaluateBatteryProfile(
        { levelPercent: 34, isCharging: false, isPowerSaveMode: false, sosActive: false },
        'battery_saver',
      ),
    ).toBe('adaptive');

    // Charging at 31% bypasses hysteresis and recovers immediately
    expect(
      evaluateBatteryProfile(
        { levelPercent: 31, isCharging: true, isPowerSaveMode: false, sosActive: false },
        'battery_saver',
      ),
    ).toBe('adaptive');
  });

  it('enforces SOS Emergency Priority at any battery level and restores profile when SOS ends', () => {
    const store = useBatteryStore.getState();

    // Drop to 10% -> critical_battery_saver (BLE low_power, 8s restart delay, non-essential deferred)
    store.applyBatteryUpdate({ levelPercent: 10, isCharging: false, supported: true });
    expect(useBatteryStore.getState().profile).toBe('critical_battery_saver');
    expect(useBatteryStore.getState().policy.bleScanMode).toBe('low_power');
    expect(useBatteryStore.getState().policy.bleScanRestartDelayMs).toBe(8000);
    expect(useBatteryStore.getState().policy.nonEssentialSyncDeferred).toBe(true);
    expect(useBatteryStore.getState().policy.sosProtected).toBe(true);

    // Activate SOS at 10% (and even 1%) -> emergency_priority overrides all battery saving
    store.setSosActive(true);
    expect(useBatteryStore.getState().profile).toBe('emergency_priority');
    expect(useBatteryStore.getState().policy.bleScanMode).toBe('low_latency');
    expect(useBatteryStore.getState().policy.gpsMode).toBe('sos_priority');
    expect(useBatteryStore.getState().policy.nonEssentialSyncDeferred).toBe(false);

    store.applyBatteryUpdate({ levelPercent: 1 });
    expect(useBatteryStore.getState().profile).toBe('emergency_priority');

    // End SOS while still at 1% -> cleanly restores critical_battery_saver (never stuck in SOS mode)
    store.setSosActive(false);
    expect(useBatteryStore.getState().profile).toBe('critical_battery_saver');
  });

  it('suppresses duplicate battery updates with identical state', () => {
    const store = useBatteryStore.getState();
    store.applyBatteryUpdate({ levelPercent: 75, isCharging: false, supported: true });
    const firstTs = useBatteryStore.getState().lastTransitionAt;

    store.applyBatteryUpdate({ levelPercent: 75, isCharging: false, supported: true });
    expect(useBatteryStore.getState().lastTransitionAt).toBe(firstTs);
  });
});
