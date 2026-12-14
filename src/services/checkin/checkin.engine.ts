import { APP_CONFIG } from '@/constants/config';
import type { CheckInState } from '@/types/emergency.types';
import type { LocationData } from '@/types/location.types';
import type { Language } from '@/types/user.types';
import { getDistanceKm } from '@/utils/location.utils';
import { buildCheckInMissedMessage } from '@/utils/sms.utils';

export type GpsValidationReason =
  | 'valid'
  | 'invalid_coordinates'
  | 'stale_location'
  | 'missing_accuracy'
  | 'inaccurate_reading';

export interface GpsValidationResult {
  valid: boolean;
  reason: GpsValidationReason;
  ageMs: number;
}

export interface GpsValidationOptions {
  maxAccuracyMeters?: number;
  maxAgeMs?: number;
}

export function validateGpsFix(
  fix: LocationData | null | undefined,
  nowMs: number,
  options?: GpsValidationOptions,
): GpsValidationResult {
  if (
    !fix ||
    !Number.isFinite(fix.latitude) ||
    !Number.isFinite(fix.longitude) ||
    fix.latitude < -90 ||
    fix.latitude > 90 ||
    fix.longitude < -180 ||
    fix.longitude > 180
  ) {
    return { valid: false, reason: 'invalid_coordinates', ageMs: Infinity };
  }

  const maxAgeMs = options?.maxAgeMs ?? APP_CONFIG.CHECKIN_STALE_LOCATION_MAX_AGE_MS;
  const maxAccuracyMeters =
    options?.maxAccuracyMeters ?? APP_CONFIG.CHECKIN_MAX_GPS_ACCURACY_METERS;

  const ageMs = Math.max(0, nowMs - fix.timestamp);
  if (!Number.isFinite(fix.timestamp) || ageMs > maxAgeMs) {
    return { valid: false, reason: 'stale_location', ageMs };
  }

  if (fix.accuracy === undefined || !Number.isFinite(fix.accuracy) || fix.accuracy < 0) {
    return { valid: false, reason: 'missing_accuracy', ageMs };
  }

  if (fix.accuracy > maxAccuracyMeters) {
    return { valid: false, reason: 'inaccurate_reading', ageMs };
  }

  return { valid: true, reason: 'valid', ageMs };
}

export interface StationaryTrackerState {
  anchorFix: LocationData | null;
  stationarySinceMs: number | null;
  consecutiveValidFixes: number;
  isStationary: boolean;
  stationaryDurationMs: number;
}

export const INITIAL_STATIONARY_STATE: StationaryTrackerState = {
  anchorFix: null,
  stationarySinceMs: null,
  consecutiveValidFixes: 0,
  isStationary: false,
  stationaryDurationMs: 0,
};

export interface StationaryEvalOptions extends GpsValidationOptions {
  movementThresholdMeters?: number;
  stationaryThresholdMs?: number;
  minConsecutiveFixes?: number;
}

export function evaluateStationaryState(
  prev: StationaryTrackerState,
  fix: LocationData | null | undefined,
  nowMs: number,
  options?: StationaryEvalOptions,
): {
  next: StationaryTrackerState;
  validation: GpsValidationResult;
  movedMeters: number | null;
} {
  const validation = validateGpsFix(fix, nowMs, options);
  if (!validation.valid || !fix) {
    // Do not advance or reset stationary timer on stale/inaccurate GPS fixes
    return {
      next: prev,
      validation,
      movedMeters: null,
    };
  }

  const movementThresholdMeters =
    options?.movementThresholdMeters ?? APP_CONFIG.CHECKIN_MOVEMENT_THRESHOLD_METERS;
  const stationaryThresholdMs =
    options?.stationaryThresholdMs ?? APP_CONFIG.CHECKIN_STATIONARY_THRESHOLD_MS;
  const minConsecutiveFixes = options?.minConsecutiveFixes ?? 2;

  if (!prev.anchorFix) {
    return {
      next: {
        anchorFix: fix,
        stationarySinceMs: nowMs,
        consecutiveValidFixes: 1,
        isStationary: false,
        stationaryDurationMs: 0,
      },
      validation,
      movedMeters: 0,
    };
  }

  const movedMeters =
    getDistanceKm(prev.anchorFix.latitude, prev.anchorFix.longitude, fix.latitude, fix.longitude) *
    1000;

  // Drift-aware threshold: require movement greater than configured threshold AND half the fix uncertainty
  const effectiveThreshold = Math.max(movementThresholdMeters, (fix.accuracy ?? 0) * 0.5);

  if (movedMeters > effectiveThreshold) {
    return {
      next: {
        anchorFix: fix,
        stationarySinceMs: nowMs,
        consecutiveValidFixes: 1,
        isStationary: false,
        stationaryDurationMs: 0,
      },
      validation,
      movedMeters,
    };
  }

  const stationarySinceMs = prev.stationarySinceMs ?? nowMs;
  const consecutiveValidFixes = prev.consecutiveValidFixes + 1;
  const stationaryDurationMs = Math.max(0, nowMs - stationarySinceMs);
  const isStationary =
    consecutiveValidFixes >= minConsecutiveFixes && stationaryDurationMs >= stationaryThresholdMs;

  return {
    next: {
      anchorFix: prev.anchorFix,
      stationarySinceMs,
      consecutiveValidFixes,
      isStationary,
      stationaryDurationMs,
    },
    validation,
    movedMeters,
  };
}

export interface EscalationCheckInput {
  state: CheckInState;
  autoEscalateConsent: boolean;
  consentAcceptedAt: number | null;
  missedCount: number;
  maxMissedReminders: number;
  lastEscalationAt: number | null;
  nowMs: number;
  cooldownMs?: number;
}

export function shouldTriggerAutoEscalation(input: EscalationCheckInput): boolean {
  if (!input.autoEscalateConsent || input.consentAcceptedAt === null) {
    return false;
  }
  if (
    input.state === 'escalating' ||
    input.state === 'escalated' ||
    input.state === 'cancelled' ||
    input.state === 'idle' ||
    input.state === 'safe'
  ) {
    return false;
  }
  if (input.missedCount < input.maxMissedReminders) {
    return false;
  }
  const cooldownMs = input.cooldownMs ?? APP_CONFIG.CHECKIN_ESCALATION_COOLDOWN_MS;
  if (input.lastEscalationAt !== null && input.nowMs - input.lastEscalationAt < cooldownMs) {
    return false;
  }
  return true;
}

export function buildCheckInEscalationMessage(
  userName: string,
  locationUrl: string,
  language: Language,
  locationSharingEnabled: boolean,
): string {
  const safeLocation = locationSharingEnabled
    ? locationUrl
    : 'Location sharing disabled by user';
  return buildCheckInMissedMessage(userName, safeLocation, language);
}
