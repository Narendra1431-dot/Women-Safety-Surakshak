import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { probeLocationPermission } from '@/services/location.service';

export type CheckInPlatform = 'web' | 'android';

export interface CheckInPlatformStatus {
  platform: CheckInPlatform;
  backgroundGuarantee: 'active_tab_only' | 'foreground_service';
  permissionState: PermissionState | 'unknown';
  batteryOptimizedWarning: boolean;
  isPageVisible: boolean;
  disclosure: string;
}

export interface AndroidCheckInBridge {
  isAvailable: () => boolean;
  startForegroundService: (sessionId: string, intervalMinutes: number) => Promise<{
    started: boolean;
    error?: string;
  }>;
  stopForegroundService: (sessionId: string) => Promise<void>;
  isIgnoringBatteryOptimizations: () => Promise<boolean>;
}

export interface CheckInPlatformAdapter {
  platform: CheckInPlatform;
  getStatus: () => Promise<CheckInPlatformStatus>;
  onLifecyclePause?: (cb: () => void) => () => void;
  startBackgroundMonitor: (sessionId: string, intervalMinutes: number) => Promise<{
    ok: boolean;
    warning?: string;
  }>;
  stopBackgroundMonitor: (sessionId: string) => Promise<void>;
}

export const webCheckInAdapter: CheckInPlatformAdapter = {
  platform: 'web',
  async getStatus(): Promise<CheckInPlatformStatus> {
    const permissionState = await probeLocationPermission();
    const isPageVisible =
      typeof document === 'undefined' ? true : document.visibilityState === 'visible';
    return {
      platform: 'web',
      backgroundGuarantee: 'active_tab_only',
      permissionState,
      batteryOptimizedWarning: false,
      isPageVisible,
      disclosure:
        'Web browser monitoring only runs while this tab is active and unlocked. Browsers suspend timers and GPS when the tab is backgrounded or closed.',
    };
  },
  onLifecyclePause(cb: () => void): () => void {
    if (typeof document === 'undefined') return () => undefined;
    const handler = (): void => {
      if (document.visibilityState === 'hidden') {
        cb();
      }
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  },
  async startBackgroundMonitor(): Promise<{ ok: boolean; warning?: string }> {
    return {
      ok: true,
      warning: 'Active-tab monitoring started. Keep this browser tab open for reliable reminders.',
    };
  },
  async stopBackgroundMonitor(): Promise<void> {
    return undefined;
  },
};

export function createAndroidCheckInAdapter(
  bridge?: AndroidCheckInBridge,
): CheckInPlatformAdapter {
  return {
    platform: 'android',
    async getStatus(): Promise<CheckInPlatformStatus> {
      const permissionState = await probeLocationPermission();
      let batteryOptimizedWarning = false;
      if (bridge?.isAvailable()) {
        try {
          const ignoring = await bridge.isIgnoringBatteryOptimizations();
          batteryOptimizedWarning = !ignoring;
        } catch {
          batteryOptimizedWarning = true;
        }
      }
      return {
        platform: 'android',
        backgroundGuarantee: 'foreground_service',
        permissionState,
        batteryOptimizedWarning,
        isPageVisible: true,
        disclosure:
          'Android Safe Check-In requires a visible foreground notification, Background Location permission, and battery optimization exemption to monitor reliably when locked.',
      };
    },
    async startBackgroundMonitor(
      sessionId: string,
      intervalMinutes: number,
    ): Promise<{ ok: boolean; warning?: string }> {
      if (!bridge || !bridge.isAvailable()) {
        return {
          ok: false,
          warning:
            'Native Android foreground service bridge is unavailable in this runtime. Falling back to active-window monitoring.',
        };
      }
      const res = await bridge.startForegroundService(sessionId, intervalMinutes);
      if (!res.started) {
        return {
          ok: false,
          warning: res.error || 'Android foreground service failed to start.',
        };
      }
      return { ok: true };
    },
    async stopBackgroundMonitor(sessionId: string): Promise<void> {
      if (bridge?.isAvailable()) {
        await bridge.stopForegroundService(sessionId);
      }
    },
  };
}

export function getActiveCheckInAdapter(): CheckInPlatformAdapter {
  if (!isAndroidNativeApp()) {
    return webCheckInAdapter;
  }
  return createAndroidCheckInAdapter({
    isAvailable: () => true,
    startForegroundService: async (sessionId, intervalMinutes) => {
      await SurakshakNative.requestLocationPermissions();
      await SurakshakNative.requestNotificationPermission();
      return SurakshakNative.startSafeCheckinService({
        sessionId,
        intervalMinutes,
        stationaryEnabled: true,
        autoEscalateConsent: false,
        repeatSeconds: 60,
      });
    },
    stopForegroundService: async () => {
      await SurakshakNative.stopSafeCheckinService();
    },
    isIgnoringBatteryOptimizations: async () => {
      const status = await SurakshakNative.getPermissionStatus();
      return status.ignoringBatteryOptimizations;
    },
  });
}
