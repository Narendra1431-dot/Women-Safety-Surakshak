import type { LocationData, UnsafeArea } from '@/types/location.types';
import { toMillis } from '@/utils/date.utils';
import { getDistanceKm } from '@/utils/location.utils';

export type AutomationNotificationType =
  | 'unsafe_zone_warning'
  | 'nearby_police'
  | 'nearby_hospital'
  | 'nearby_fire_station'
  | 'five_min_stop_alert'
  | 'journey_started'
  | 'journey_completed'
  | 'gps_lost'
  | 'gps_restored'
  | 'sos_status'
  | 'emergency_contact_notified'
  | 'automation_error';

export type NotificationPriority = 'critical' | 'high' | 'normal' | 'low';

export interface AutomationNotification {
  id: string;
  dedupeKey: string;
  type: AutomationNotificationType;
  priority: NotificationPriority;
  title: string;
  message: string;
  distanceLabel?: string;
  timestamp: number;
  expiresAt: number;
  primaryActionLabel?: string;
  secondaryActionLabel?: string;
  payload?: Record<string, unknown>;
}

export const PRIORITY_WEIGHT: Record<NotificationPriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

export const UNSAFE_REPORT_MAX_AGE_MS = 30 * 24 * 3600_000; // 30 days freshness window
export const UNSAFE_REENTRY_COOLDOWN_MS = 15 * 60_000; // 15 min before re-alerting same zone

export interface UnsafeZoneProximityMatch {
  area: UnsafeArea;
  distanceMeters: number;
  isVerified: boolean;
  isFresh: boolean;
  dedupeKey: string;
}

export function evaluateUnsafeZoneProximity(
  location: LocationData | null,
  areas: UnsafeArea[],
  alreadyAlertedAt: Record<string, number>,
  nowMs = Date.now(),
): UnsafeZoneProximityMatch[] {
  if (!location) return [];
  const matches: UnsafeZoneProximityMatch[] = [];

  for (const area of areas) {
    const createdMs = toMillis(area.createdAt) ?? nowMs;
    const ageMs = nowMs - createdMs;
    const isFresh = ageMs >= 0 && ageMs <= UNSAFE_REPORT_MAX_AGE_MS;
    if (!isFresh) continue;

    const distanceMeters = Math.round(
      getDistanceKm(location.latitude, location.longitude, area.latitude, area.longitude) * 1000,
    );
    const triggerRadius = Math.max(area.radiusMeters || 200, 250);
    if (distanceMeters > triggerRadius) continue;

    const lastAlerted = alreadyAlertedAt[area.id];
    if (lastAlerted !== undefined && nowMs - lastAlerted < UNSAFE_REENTRY_COOLDOWN_MS) {
      continue;
    }

    matches.push({
      area,
      distanceMeters,
      isVerified: area.status === 'approved',
      isFresh,
      dedupeKey: `unsafe_${area.id}_${Math.floor(nowMs / UNSAFE_REENTRY_COOLDOWN_MS)}`,
    });
  }

  return matches.sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/**
 * Checks if current location has deviated beyond `thresholdMeters` from the straight/planned
 * corridor between origin and destination.
 */
export function evaluateRouteDeviation(
  origin: { latitude: number; longitude: number } | null,
  destination: { latitude: number; longitude: number } | null,
  current: LocationData | null,
  thresholdMeters = 350,
): { deviated: boolean; deviationMeters: number } {
  if (!origin || !destination || !current) {
    return { deviated: false, deviationMeters: 0 };
  }
  const dOrigCurr = getDistanceKm(origin.latitude, origin.longitude, current.latitude, current.longitude) * 1000;
  const dCurrDest = getDistanceKm(current.latitude, current.longitude, destination.latitude, destination.longitude) * 1000;
  const dOrigDest = getDistanceKm(origin.latitude, origin.longitude, destination.latitude, destination.longitude) * 1000;

  if (dOrigDest < 50) {
    return { deviated: false, deviationMeters: 0 };
  }
  // Excess detour beyond direct distance + corridor allowance
  const detour = Math.max(0, dOrigCurr + dCurrDest - dOrigDest);
  return {
    deviated: detour > thresholdMeters,
    deviationMeters: Math.round(detour),
  };
}

export function isNotificationStale(n: AutomationNotification, nowMs = Date.now()): boolean {
  return nowMs > n.expiresAt;
}
