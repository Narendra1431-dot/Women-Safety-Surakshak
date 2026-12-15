export type BatteryProfile =
  | 'normal'
  | 'adaptive'
  | 'battery_saver'
  | 'critical_battery_saver'
  | 'emergency_priority';

export type BleScanMode = 'low_latency' | 'balanced' | 'low_power';

export interface BatterySnapshot {
  levelPercent: number | null;
  isCharging: boolean;
  isPowerSaveMode: boolean;
  sosActive: boolean;
  updatedAt: number;
}

export interface BatteryResourcePolicy {
  profile: BatteryProfile;
  bleScanMode: BleScanMode;
  bleScanWindowMs: number;
  bleScanRestartDelayMs: number;
  nonEssentialSyncDeferred: boolean;
  reduceAnimations: boolean;
  gpsMode: 'normal' | 'efficient' | 'on_demand' | 'sos_priority';
  sosProtected: true;
}

export const BATTERY_THRESHOLDS = {
  NORMAL_MIN_PERCENT: 81,
  ADAPTIVE_MIN_PERCENT: 31,
  SAVER_MIN_PERCENT: 16,
  CRITICAL_MAX_PERCENT: 15,
  /**
   * 3% hysteresis prevents rapid oscillation when discharging right on 80%, 30%, or 15%.
   * Charging bypasses hysteresis upward so recovery is immediate when plugged in.
   */
  HYSTERESIS_RECOVERY_DELTA: 3,
} as const;

export function sanitizeBatteryPercent(raw: number | null | undefined): number | null {
  if (raw === null || raw === undefined || !Number.isFinite(raw)) {
    return null;
  }
  const rounded = Math.round(raw);
  if (rounded < 0 || rounded > 100) {
    return null;
  }
  return rounded;
}

export function evaluateBatteryProfile(
  snapshot: Pick<BatterySnapshot, 'levelPercent' | 'isCharging' | 'isPowerSaveMode' | 'sosActive'>,
  previousProfile?: BatteryProfile,
): BatteryProfile {
  // SOS Emergency Priority ALWAYS overrides every battery-saving policy
  if (snapshot.sosActive) {
    return 'emergency_priority';
  }

  const level = sanitizeBatteryPercent(snapshot.levelPercent);
  if (level === null) {
    return snapshot.isPowerSaveMode ? 'battery_saver' : 'normal';
  }

  const delta = snapshot.isCharging ? 0 : BATTERY_THRESHOLDS.HYSTERESIS_RECOVERY_DELTA;

  // Apply hysteresis only when recovering upward while discharging from a more restrictive profile
  if (!snapshot.isCharging && previousProfile && previousProfile !== 'emergency_priority') {
    if (
      previousProfile === 'critical_battery_saver' &&
      level > BATTERY_THRESHOLDS.CRITICAL_MAX_PERCENT &&
      level <= BATTERY_THRESHOLDS.CRITICAL_MAX_PERCENT + delta
    ) {
      return 'critical_battery_saver';
    }
    if (
      previousProfile === 'battery_saver' &&
      level >= BATTERY_THRESHOLDS.ADAPTIVE_MIN_PERCENT &&
      level < BATTERY_THRESHOLDS.ADAPTIVE_MIN_PERCENT + delta
    ) {
      return 'battery_saver';
    }
    if (
      previousProfile === 'adaptive' &&
      level >= BATTERY_THRESHOLDS.NORMAL_MIN_PERCENT &&
      level < BATTERY_THRESHOLDS.NORMAL_MIN_PERCENT + delta
    ) {
      return 'adaptive';
    }
  }

  if (level >= BATTERY_THRESHOLDS.NORMAL_MIN_PERCENT) {
    return snapshot.isPowerSaveMode && !snapshot.isCharging ? 'battery_saver' : 'normal';
  }
  if (level >= BATTERY_THRESHOLDS.ADAPTIVE_MIN_PERCENT) {
    return snapshot.isPowerSaveMode && !snapshot.isCharging ? 'battery_saver' : 'adaptive';
  }
  if (level >= BATTERY_THRESHOLDS.SAVER_MIN_PERCENT) {
    return 'battery_saver';
  }
  return 'critical_battery_saver';
}

const POLICY_MAP: Record<BatteryProfile, BatteryResourcePolicy> = {
  normal: {
    profile: 'normal',
    bleScanMode: 'low_latency',
    bleScanWindowMs: 25_000,
    bleScanRestartDelayMs: 800,
    nonEssentialSyncDeferred: false,
    reduceAnimations: false,
    gpsMode: 'normal',
    sosProtected: true,
  },
  adaptive: {
    profile: 'adaptive',
    bleScanMode: 'low_latency',
    bleScanWindowMs: 20_000,
    bleScanRestartDelayMs: 1_500,
    nonEssentialSyncDeferred: false,
    reduceAnimations: false,
    gpsMode: 'efficient',
    sosProtected: true,
  },
  battery_saver: {
    profile: 'battery_saver',
    bleScanMode: 'balanced',
    bleScanWindowMs: 15_000,
    bleScanRestartDelayMs: 4_000,
    nonEssentialSyncDeferred: true,
    reduceAnimations: true,
    gpsMode: 'on_demand',
    sosProtected: true,
  },
  critical_battery_saver: {
    profile: 'critical_battery_saver',
    bleScanMode: 'low_power',
    bleScanWindowMs: 10_000,
    bleScanRestartDelayMs: 8_000,
    nonEssentialSyncDeferred: true,
    reduceAnimations: true,
    gpsMode: 'on_demand',
    sosProtected: true,
  },
  emergency_priority: {
    profile: 'emergency_priority',
    bleScanMode: 'low_latency',
    bleScanWindowMs: 25_000,
    bleScanRestartDelayMs: 800,
    nonEssentialSyncDeferred: false,
    reduceAnimations: false,
    gpsMode: 'sos_priority',
    sosProtected: true,
  },
};

export function getResourcePolicy(profile: BatteryProfile): BatteryResourcePolicy {
  return POLICY_MAP[profile];
}
