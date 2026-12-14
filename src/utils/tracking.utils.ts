import { APP_CONFIG } from '@/constants/config';
import type { LiveTrackingProfile } from '@/types/location.types';
import { getDistanceKm } from '@/utils/location.utils';

const METERS_PER_KM = 1000;
const MS_PER_SECOND = 1000;
const PERCENT = 100;
const HEX_RADIX = 16;
const HEX_BYTE_WIDTH = 2;

interface Coordinate {
  latitude: number;
  longitude: number;
}

export async function generateShareToken(): Promise<string> {
  const bytes = new Uint8Array(APP_CONFIG.LIVE_LOCATION_SHARE_TOKEN_BYTES);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(HEX_RADIX).padStart(HEX_BYTE_WIDTH, '0')).join(
    '',
  );
}

export function buildTrackingUrl(baseUrl: string | undefined, token: string): string | null {
  if (baseUrl === undefined || baseUrl.length === 0) return null;
  return `${baseUrl.replace(/\/+$/, '')}/${token}`;
}

export interface TrackingProfileInput {
  speedMps: number | undefined;
  batteryLevel: number | undefined;
  isCharging: boolean;
  stationarySinceMs: number | null;
  nowMs: number;
}

export function nextStationarySince(
  speedMps: number | undefined,
  previous: number | null,
  nowMs: number,
): number | null {
  if (speedMps === undefined) return previous;
  if (speedMps >= APP_CONFIG.LIVE_LOCATION_WALKING_SPEED_MPS) return null;
  return previous ?? nowMs;
}

export function selectTrackingProfile(input: TrackingProfileInput): LiveTrackingProfile {
  const { speedMps, batteryLevel, isCharging, stationarySinceMs, nowMs } = input;
  if (
    batteryLevel !== undefined &&
    !isCharging &&
    batteryLevel * PERCENT <= APP_CONFIG.LIVE_LOCATION_LOW_BATTERY_PERCENT
  ) {
    return 'low_battery';
  }
  if (speedMps === undefined) return 'walking';
  if (speedMps >= APP_CONFIG.LIVE_LOCATION_MOVING_SPEED_MPS) return 'moving';
  if (speedMps >= APP_CONFIG.LIVE_LOCATION_WALKING_SPEED_MPS) return 'walking';
  const stillForMs = stationarySinceMs === null ? 0 : nowMs - stationarySinceMs;
  return stillForMs >= APP_CONFIG.LIVE_LOCATION_STATIONARY_AFTER_SECONDS * MS_PER_SECOND
    ? 'stationary'
    : 'walking';
}

export interface ArrivalState {
  armed: boolean;
  insideFixes: number;
}

export const INITIAL_ARRIVAL_STATE: ArrivalState = { armed: false, insideFixes: 0 };

export function evaluateArrival(
  state: ArrivalState,
  distanceMetersValue: number,
  accuracyMeters: number | undefined,
): { state: ArrivalState; arrived: boolean } {
  if (
    accuracyMeters !== undefined &&
    accuracyMeters > APP_CONFIG.LIVE_LOCATION_ARRIVAL_MAX_ACCURACY_METERS
  ) {
    return { state, arrived: false };
  }
  if (distanceMetersValue >= APP_CONFIG.LIVE_LOCATION_ARRIVAL_ARM_METERS) {
    return { state: { armed: true, insideFixes: 0 }, arrived: false };
  }
  if (!state.armed || distanceMetersValue > APP_CONFIG.LIVE_LOCATION_ARRIVAL_RADIUS_METERS) {
    return { state: { armed: state.armed, insideFixes: 0 }, arrived: false };
  }
  const insideFixes = state.insideFixes + 1;
  return {
    state: { armed: true, insideFixes },
    arrived: insideFixes >= APP_CONFIG.LIVE_LOCATION_ARRIVAL_CONFIRM_FIXES,
  };
}

export function distanceMeters(from: Coordinate, to: Coordinate): number {
  return getDistanceKm(from.latitude, from.longitude, to.latitude, to.longitude) * METERS_PER_KM;
}

export function shouldAppendPoint(last: Coordinate | null, next: Coordinate): boolean {
  if (last === null) return true;
  const movedMeters =
    getDistanceKm(last.latitude, last.longitude, next.latitude, next.longitude) * METERS_PER_KM;
  return movedMeters >= APP_CONFIG.LIVE_LOCATION_TRAIL_MIN_DISTANCE_METERS;
}
