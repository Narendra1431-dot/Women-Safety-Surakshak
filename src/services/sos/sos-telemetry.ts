import {
  isAndroidNativeApp,
  type NativeBatteryHealth,
  SurakshakNative,
} from '@/services/android/surakshak-native';
import { sanitizeBatteryPercent } from '@/services/battery/battery-policy';
import { useBatteryStore } from '@/stores/battery.store';

export interface SosTelemetrySnapshot {
  batteryPercent: number | null;
  isCharging: boolean | null;
  batteryHealth: NativeBatteryHealth | null;
  temperatureCelsius: number | null;
  deviceManufacturer: string | null;
  deviceModel: string | null;
  installationId: string;
}

const INSTALLATION_ID_KEY = 'surakshak_installation_id';

function generateRandomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `SRK-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    }
  } catch {
    // ignore
  }
  const hex = Math.floor(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, '0')
    .toUpperCase();
  return `SRK-${hex}`;
}

/**
 * Returns a privacy-safe, app-generated Surakshak installation ID.
 * Never reads IMEI, IMSI, SIM serial, MAC address, or Advertising ID.
 */
export function getOrCreateInstallationId(): string {
  try {
    const existing = localStorage.getItem(INSTALLATION_ID_KEY);
    if (existing && /^SRK-[A-Z0-9]{6,16}$/.test(existing)) {
      return existing;
    }
    const created = generateRandomId();
    localStorage.setItem(INSTALLATION_ID_KEY, created);
    return created;
  } catch {
    return generateRandomId();
  }
}

/**
 * Collects optional battery and safe device telemetry for Emergency SOS.
 * Never blocks or throws: resolves immediately from store if available, or races
 * native/web battery APIs against a short timeout (default 250ms).
 */
export async function collectSosTelemetryNonBlocking(
  timeoutMs = 250,
): Promise<SosTelemetrySnapshot> {
  const installationId = getOrCreateInstallationId();
  const store = useBatteryStore.getState();

  const snapshot: SosTelemetrySnapshot = {
    batteryPercent: store.levelPercent,
    isCharging: store.supported || store.levelPercent !== null ? store.isCharging : null,
    batteryHealth: store.batteryHealth,
    temperatureCelsius: store.temperatureCelsius,
    deviceManufacturer: store.deviceManufacturer,
    deviceModel: store.deviceModel,
    installationId,
  };

  if (snapshot.batteryPercent !== null && snapshot.batteryHealth !== null) {
    return snapshot;
  }

  try {
    if (isAndroidNativeApp()) {
      const native = await Promise.race([
        SurakshakNative.getBatteryStatus(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
      ]);
      if (native) {
        return {
          batteryPercent: sanitizeBatteryPercent(native.levelPercent),
          isCharging: native.isCharging,
          batteryHealth: native.batteryHealth ?? 'UNAVAILABLE',
          temperatureCelsius: native.temperatureCelsius ?? null,
          deviceManufacturer: native.deviceManufacturer || null,
          deviceModel: native.deviceModel || null,
          installationId,
        };
      }
    } else if (
      typeof navigator !== 'undefined' &&
      'getBattery' in navigator &&
      typeof (navigator as { getBattery?: () => Promise<{ level: number; charging: boolean }> }).getBattery === 'function'
    ) {
      const bat = await Promise.race([
        (navigator as { getBattery: () => Promise<{ level: number; charging: boolean }> }).getBattery(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
      ]);
      if (bat) {
        return {
          ...snapshot,
          batteryPercent: sanitizeBatteryPercent(Math.round(bat.level * 100)),
          isCharging: Boolean(bat.charging),
          batteryHealth: snapshot.batteryHealth ?? 'UNAVAILABLE',
        };
      }
    }
  } catch {
    // Optional telemetry failure must never block or fail SOS
  }

  return snapshot;
}
