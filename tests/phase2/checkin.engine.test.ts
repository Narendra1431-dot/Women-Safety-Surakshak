import { beforeEach, describe, expect, it } from 'vitest';
import {
  createAndroidCheckInAdapter,
  webCheckInAdapter,
} from '@/services/checkin/checkin.adapters';
import {
  buildCheckInEscalationMessage,
  evaluateStationaryState,
  INITIAL_STATIONARY_STATE,
  shouldTriggerAutoEscalation,
  validateGpsFix,
} from '@/services/checkin/checkin.engine';
import { useSafetyStore } from '@/stores/safety.store';

describe('Phase 2 — Safe Check-In Engine & Platform Adapters', () => {
  beforeEach(() => {
    localStorage.clear();
    useSafetyStore.getState().stopSafeCheckIn();
    useSafetyStore.getState().clearCheckInHistory();
  });

  it('rejects inaccurate, missing-accuracy, invalid, and stale GPS readings', () => {
    const now = 1_700_000_000_000;

    expect(validateGpsFix(null, now).reason).toBe('invalid_coordinates');
    expect(
      validateGpsFix({ latitude: 95, longitude: 77, accuracy: 10, timestamp: now }, now).reason,
    ).toBe('invalid_coordinates');
    expect(
      validateGpsFix({ latitude: 17.38, longitude: 78.48, accuracy: 10, timestamp: now - 150_000 }, now)
        .reason,
    ).toBe('stale_location');
    expect(
      validateGpsFix({ latitude: 17.38, longitude: 78.48, timestamp: now }, now).reason,
    ).toBe('missing_accuracy');
    expect(
      validateGpsFix({ latitude: 17.38, longitude: 78.48, accuracy: 85, timestamp: now }, now).reason,
    ).toBe('inaccurate_reading');

    const valid = validateGpsFix(
      { latitude: 17.38, longitude: 78.48, accuracy: 15, timestamp: now - 2000 },
      now,
    );
    expect(valid.valid).toBe(true);
    expect(valid.reason).toBe('valid');
  });

  it('filters GPS drift and triggers 5-minute stationary detection accurately', () => {
    const t0 = 1_700_000_000_000;
    const anchor = { latitude: 17.385, longitude: 78.4867, accuracy: 12, timestamp: t0 };

    // First valid fix sets anchor
    const r1 = evaluateStationaryState(INITIAL_STATIONARY_STATE, anchor, t0);
    expect(r1.next.isStationary).toBe(false);
    expect(r1.next.consecutiveValidFixes).toBe(1);

    // Small drift (~11m) at 3 minutes -> still stationary, not yet 5 minutes
    const driftFix = {
      latitude: 17.3851,
      longitude: 78.4867,
      accuracy: 15,
      timestamp: t0 + 180_000,
    };
    const r2 = evaluateStationaryState(r1.next, driftFix, t0 + 180_000);
    expect(r2.next.isStationary).toBe(false);
    expect(r2.next.consecutiveValidFixes).toBe(2);

    // Inaccurate fix at 5 minutes is ignored and does not trigger false stationary
    const badFix = {
      latitude: 17.3851,
      longitude: 78.4867,
      accuracy: 120,
      timestamp: t0 + 305_000,
    };
    const rBad = evaluateStationaryState(r2.next, badFix, t0 + 305_000);
    expect(rBad.validation.valid).toBe(false);
    expect(rBad.next.isStationary).toBe(false);

    // Valid fix at 5m05s -> triggers stationary detection
    const fiveMinFix = {
      latitude: 17.38505,
      longitude: 78.48672,
      accuracy: 12,
      timestamp: t0 + 305_000,
    };
    const r3 = evaluateStationaryState(r2.next, fiveMinFix, t0 + 305_000);
    expect(r3.next.isStationary).toBe(true);
    expect(r3.next.stationaryDurationMs).toBeGreaterThanOrEqual(300_000);

    // Real movement (~220m) resets stationary state
    const movedFix = {
      latitude: 17.387,
      longitude: 78.4867,
      accuracy: 12,
      timestamp: t0 + 320_000,
    };
    const r4 = evaluateStationaryState(r3.next, movedFix, t0 + 320_000);
    expect(r4.next.isStationary).toBe(false);
    expect(r4.next.stationaryDurationMs).toBe(0);
  });

  it('requires explicit consent and enforces cooldown against duplicate escalation', () => {
    const now = 1_700_000_000_000;

    // Missing response without consent NEVER escalates
    expect(
      shouldTriggerAutoEscalation({
        state: 'reminder_pending',
        autoEscalateConsent: false,
        consentAcceptedAt: null,
        missedCount: 5,
        maxMissedReminders: 2,
        lastEscalationAt: null,
        nowMs: now,
      }),
    ).toBe(false);

    // Explicit consent + missed >= max -> escalates
    expect(
      shouldTriggerAutoEscalation({
        state: 'reminder_pending',
        autoEscalateConsent: true,
        consentAcceptedAt: now - 600_000,
        missedCount: 2,
        maxMissedReminders: 2,
        lastEscalationAt: null,
        nowMs: now,
      }),
    ).toBe(true);

    // Cooldown prevents duplicate escalation
    expect(
      shouldTriggerAutoEscalation({
        state: 'reminder_pending',
        autoEscalateConsent: true,
        consentAcceptedAt: now - 600_000,
        missedCount: 3,
        maxMissedReminders: 2,
        lastEscalationAt: now - 10_000,
        nowMs: now,
      }),
    ).toBe(false);
  });

  it('handles reminder repetition, safe confirmation, help request, and cancellation in store', () => {
    const store = useSafetyStore.getState();
    store.startSafeCheckIn(15, ['c1'], { autoEscalateConsent: false });

    const r1 = store.triggerCheckInReminder('stationary_5min', 1000);
    expect(r1).not.toBeNull();
    expect(useSafetyStore.getState().checkInState).toBe('reminder_pending');

    // Repeat reminder increments missed count
    store.triggerCheckInReminder('repeat_reminder', 61_000);
    expect(useSafetyStore.getState().checkInMissedCount).toBe(1);

    // I AM SAFE resets missed count and returns to monitoring
    store.respondToCheckIn('safe', 65_000);
    expect(useSafetyStore.getState().checkInState).toBe('monitoring');
    expect(useSafetyStore.getState().checkInMissedCount).toBe(0);

    // I NEED HELP moves to help_requested
    store.triggerCheckInReminder('interval_elapsed', 90_000);
    store.respondToCheckIn('help', 95_000);
    expect(useSafetyStore.getState().checkInState).toBe('help_requested');

    // CANCEL / NOT NOW stops session cleanly
    store.startSafeCheckIn(15, ['c1']);
    store.triggerCheckInReminder('interval_elapsed', 100_000);
    store.respondToCheckIn('cancel', 105_000);
    expect(useSafetyStore.getState().checkInActive).toBe(false);
    expect(useSafetyStore.getState().checkInState).toBe('cancelled');
  });

  it('respects location-sharing privacy setting in escalation messages', () => {
    const hidden = buildCheckInEscalationMessage(
      'Riya',
      'https://www.google.com/maps/place/17.385,78.4867',
      'en',
      false,
    );
    expect(hidden).not.toContain('17.385');
    expect(hidden).toContain('Location sharing disabled by user');

    const shared = buildCheckInEscalationMessage(
      'Riya',
      'https://www.google.com/maps/place/17.385,78.4867',
      'en',
      true,
    );
    expect(shared).toContain('17.385,78.4867');
  });

  it('discloses web background limitations and handles Android bridge failure', async () => {
    const webStatus = await webCheckInAdapter.getStatus();
    expect(webStatus.backgroundGuarantee).toBe('active_tab_only');
    expect(webStatus.disclosure.toLowerCase()).toContain('active');

    const unavailableAndroid = createAndroidCheckInAdapter();
    const startRes = await unavailableAndroid.startBackgroundMonitor('chk_1', 15);
    expect(startRes.ok).toBe(false);
    expect(startRes.warning).toContain('unavailable');

    const failingAndroid = createAndroidCheckInAdapter({
      isAvailable: () => true,
      startForegroundService: async () => ({ started: false, error: 'Battery saver blocked' }),
      stopForegroundService: async () => undefined,
      isIgnoringBatteryOptimizations: async () => false,
    });
    const androidStatus = await failingAndroid.getStatus();
    expect(androidStatus.batteryOptimizedWarning).toBe(true);
    const failedStart = await failingAndroid.startBackgroundMonitor('chk_2', 15);
    expect(failedStart.ok).toBe(false);
    expect(failedStart.warning).toContain('Battery saver blocked');
  });
});
