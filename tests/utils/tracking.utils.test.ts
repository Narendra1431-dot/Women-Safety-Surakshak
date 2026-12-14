import { describe, expect, it } from 'vitest';
import { APP_CONFIG } from '@/constants/config';
import {
  INITIAL_ARRIVAL_STATE,
  buildTrackingUrl,
  distanceMeters,
  evaluateArrival,
  generateShareToken,
  nextStationarySince,
  selectTrackingProfile,
  shouldAppendPoint,
  type TrackingProfileInput,
} from '@/utils/tracking.utils';

const NOW = 1_700_000_000_000;
const STILL_FOR_LONG = NOW - (APP_CONFIG.LIVE_LOCATION_STATIONARY_AFTER_SECONDS + 1) * 1000;

function input(overrides: Partial<TrackingProfileInput> = {}): TrackingProfileInput {
  return {
    speedMps: 1.4,
    batteryLevel: 0.8,
    isCharging: false,
    stationarySinceMs: null,
    nowMs: NOW,
    ...overrides,
  };
}

describe('tracking.utils', () => {
  it.each([
    [0, 'walking'],
    [APP_CONFIG.LIVE_LOCATION_WALKING_SPEED_MPS, 'walking'],
    [1.4, 'walking'],
    [APP_CONFIG.LIVE_LOCATION_MOVING_SPEED_MPS - 0.01, 'walking'],
    [APP_CONFIG.LIVE_LOCATION_MOVING_SPEED_MPS, 'moving'],
    [20, 'moving'],
  ] as const)('speed %p m/s gives %s', (speedMps, expected) => {
    expect(selectTrackingProfile(input({ speedMps }))).toBe(expected);
  });

  it('uses battery saver at or below threshold unless charging', () => {
    const threshold = APP_CONFIG.LIVE_LOCATION_LOW_BATTERY_PERCENT / 100;
    expect(selectTrackingProfile(input({ speedMps: 20, batteryLevel: threshold }))).toBe(
      'low_battery',
    );
    expect(
      selectTrackingProfile(input({ speedMps: 20, batteryLevel: threshold, isCharging: true })),
    ).toBe('moving');
  });

  it('transitions to stationary after sustained stillness', () => {
    expect(
      selectTrackingProfile(input({ speedMps: 0, stationarySinceMs: STILL_FOR_LONG })),
    ).toBe('stationary');
    expect(nextStationarySince(0, null, NOW)).toBe(NOW);
    expect(nextStationarySince(2.0, NOW, NOW + 1000)).toBeNull();
  });

  it('arms and confirms arrival only after leaving arm radius and confirming consecutive fixes', () => {
    let state = INITIAL_ARRIVAL_STATE;
    // Imprecise fix ignored
    expect(evaluateArrival(state, 50, 250).arrived).toBe(false);
    // Starting right next to destination does not arm
    expect(evaluateArrival(state, 30, 10).state.armed).toBe(false);
    // Moving far away arms it
    state = evaluateArrival(state, 300, 10).state;
    expect(state.armed).toBe(true);
    // 1st fix inside radius
    const first = evaluateArrival(state, 50, 10);
    expect(first.arrived).toBe(false);
    // 2nd consecutive fix confirms arrival
    const second = evaluateArrival(first.state, 40, 10);
    expect(second.arrived).toBe(true);
  });

  it('generates 128-bit hex share tokens and formats tracking URLs', async () => {
    const token = await generateShareToken();
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    expect(buildTrackingUrl('https://track.womensafety.in/', token)).toBe(
      `https://track.womensafety.in/${token}`,
    );
    expect(buildTrackingUrl(undefined, token)).toBeNull();
  });

  it('decimates route points below minimum threshold', () => {
    const origin = { latitude: 19.076, longitude: 72.8777 };
    expect(shouldAppendPoint(null, origin)).toBe(true);
    expect(shouldAppendPoint(origin, { latitude: 19.07601, longitude: 72.87771 })).toBe(false);
    expect(distanceMeters(origin, { latitude: 19.086, longitude: 72.8777 })).toBeGreaterThan(500);
  });
});
