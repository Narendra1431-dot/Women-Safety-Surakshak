import { STORAGE_KEYS } from '@/constants/storage';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { voiceNotificationService } from '@/services/notifications/voice-notification.service';
import { recordingService } from '@/services/recording/recording.service';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useVoiceNotificationStore } from '@/stores/voice-notification.store';

const LOCATION_FRESHNESS_LIMIT_MS = 2 * 60_000;

export type DiagnosticStatus = 'PASS' | 'WARNING' | 'FAIL' | 'NOT_TESTED' | 'NOT_APPLICABLE';

export type DiagnosticCategory =
  | 'device'
  | 'location'
  | 'notifications'
  | 'microphone'
  | 'bluetooth'
  | 'internet'
  | 'storage'
  | 'background';

export interface DiagnosticItem {
  id: string;
  featureName: string;
  category: DiagnosticCategory;
  status: DiagnosticStatus;
  lastCheckedAt: number;
  explanation: string;
  suggestedAction: string;
  errorDetails?: string;
}

export interface DiagnosticLogEntry {
  id: string;
  timestamp: number;
  featureName: string;
  category: DiagnosticCategory;
  errorCode?: string;
  message: string;
  severity: 'info' | 'warning' | 'error';
}

export interface DeviceInfoSummary {
  platform: string;
  appVersion: string;
  capacitorNative: boolean;
  userAgentSummary: string;
  online: boolean;
  usableStorageMb: number | null;
  checkedAt: number;
}

export interface DiagnosticsReport {
  generatedAt: number;
  deviceInfo: DeviceInfoSummary;
  items: DiagnosticItem[];
  summary: {
    pass: number;
    warning: number;
    fail: number;
    notApplicable: number;
  };
}

const MAX_DIAGNOSTIC_LOGS = 100;

export function sanitizeDiagnosticText(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED_PHONE]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/(-?\d{1,2}\.\d{4,}),\s*(-?\d{1,3}\.\d{4,})/g, '[REDACTED_COORDS]');
}

export function loadDiagnosticLogs(): DiagnosticLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DIAGNOSTIC_LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiagnosticLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendDiagnosticLog(
  entry: Omit<DiagnosticLogEntry, 'id' | 'timestamp' | 'message'> & { message: string },
): DiagnosticLogEntry {
  const safeEntry: DiagnosticLogEntry = {
    id: `dlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    featureName: entry.featureName,
    category: entry.category,
    errorCode: entry.errorCode,
    message: sanitizeDiagnosticText(entry.message),
    severity: entry.severity,
  };
  const next = [safeEntry, ...loadDiagnosticLogs()].slice(0, MAX_DIAGNOSTIC_LOGS);
  try {
    localStorage.setItem(STORAGE_KEYS.DIAGNOSTIC_LOGS, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return safeEntry;
}

export function clearDiagnosticLogs(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.DIAGNOSTIC_LOGS);
  } catch {
    // ignore
  }
}

export function computeDiagnosticsSummary(items: DiagnosticItem[]): DiagnosticsReport['summary'] {
  return items.reduce(
    (acc, item) => {
      if (item.status === 'PASS') acc.pass += 1;
      else if (item.status === 'WARNING') acc.warning += 1;
      else if (item.status === 'FAIL') acc.fail += 1;
      else if (item.status === 'NOT_APPLICABLE') acc.notApplicable += 1;
      return acc;
    },
    { pass: 0, warning: 0, fail: 0, notApplicable: 0 },
  );
}

class DiagnosticsService {
  async runCheck(
    category: DiagnosticCategory,
    options?: { firebaseConfigured?: boolean; firebaseSignedIn?: boolean; cloudSyncError?: string | null },
  ): Promise<DiagnosticItem> {
    const now = Date.now();
    try {
      switch (category) {
        case 'device':
          return this.checkDevice(now);
        case 'location':
          return await this.checkLocation(now);
        case 'notifications':
          return await this.checkNotifications(now);
        case 'microphone':
          return await this.checkMicrophone(now);
        case 'bluetooth':
          return await this.checkBluetooth(now);
        case 'internet':
          return await this.checkInternetAndCloud(now, options);
        case 'storage':
          return await this.checkStorage(now);
        case 'background':
          return await this.checkBackgroundServices(now);
      }
    } catch (err) {
      const msg = sanitizeDiagnosticText(err instanceof Error ? err.message : 'Diagnostic check failed');
      appendDiagnosticLog({
        featureName: category,
        category,
        message: msg,
        severity: 'error',
      });
      return {
        id: `diag_${category}`,
        featureName: category.toUpperCase(),
        category,
        status: 'FAIL',
        lastCheckedAt: now,
        explanation: 'Diagnostic check threw an unexpected error.',
        suggestedAction: 'Retry this check.',
        errorDetails: msg,
      };
    }
  }

  async runAll(options?: {
    firebaseConfigured?: boolean;
    firebaseSignedIn?: boolean;
    cloudSyncError?: string | null;
    onProgress?: (completed: number, total: number) => void;
  }): Promise<DiagnosticsReport> {
    const categories: DiagnosticCategory[] = [
      'device',
      'location',
      'notifications',
      'microphone',
      'bluetooth',
      'internet',
      'storage',
      'background',
    ];
    const items: DiagnosticItem[] = [];
    for (let i = 0; i < categories.length; i++) {
      const item = await this.runCheck(categories[i], options);
      items.push(item);
      options?.onProgress?.(i + 1, categories.length);
    }

    const storageItem = items.find((x) => x.category === 'storage');
    let usableMb: number | null = null;
    if (isAndroidNativeApp()) {
      try {
        const info = await SurakshakNative.getStorageInfo();
        usableMb = Math.round(info.usableSpaceBytes / (1024 * 1024));
      } catch {
        usableMb = null;
      }
    }

    const report: DiagnosticsReport = {
      generatedAt: Date.now(),
      deviceInfo: {
        platform: isAndroidNativeApp() ? 'Android (Capacitor)' : 'Web / Browser',
        appVersion: '1.0.0',
        capacitorNative: isAndroidNativeApp(),
        userAgentSummary:
          typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'Node / Test',
        online: typeof navigator !== 'undefined' ? navigator.onLine : true,
        usableStorageMb: usableMb ?? (storageItem?.status === 'PASS' ? null : 0),
        checkedAt: Date.now(),
      },
      items,
      summary: computeDiagnosticsSummary(items),
    };

    try {
      localStorage.setItem(STORAGE_KEYS.DIAGNOSTIC_LAST_REPORT, JSON.stringify(report));
    } catch {
      // ignore
    }
    return report;
  }

  private checkDevice(now: number): DiagnosticItem {
    return {
      id: 'diag_device',
      featureName: 'Device & App Runtime',
      category: 'device',
      status: 'PASS',
      lastCheckedAt: now,
      explanation: `Running Surakshak on ${
        isAndroidNativeApp() ? 'Android Native (Capacitor)' : 'Web Runtime'
      }.`,
      suggestedAction: 'No action needed.',
    };
  }

  private async checkLocation(now: number): Promise<DiagnosticItem> {
    const locState = useLocationStore.getState();
    let fineGranted = locState.gpsStatus !== 'permission_denied';
    let gpsEnabled = locState.gpsStatus !== 'disabled';

    if (isAndroidNativeApp()) {
      const perms = await SurakshakNative.getPermissionStatus();
      fineGranted = perms.fineLocation;
      gpsEnabled = perms.gpsEnabled ?? true;
    }

    if (!fineGranted || locState.gpsStatus === 'permission_denied') {
      appendDiagnosticLog({
        featureName: 'Location & GPS',
        category: 'location',
        errorCode: 'PERMISSION_DENIED',
        message: 'Location permission denied by user or OS.',
        severity: 'error',
      });
      return {
        id: 'diag_location',
        featureName: 'Location & GPS',
        category: 'location',
        status: 'FAIL',
        lastCheckedAt: now,
        explanation: 'Location permission is denied.',
        suggestedAction: 'Grant Precise Location permission in Android App Settings.',
        errorDetails: 'permission_denied',
      };
    }

    if (!gpsEnabled || locState.gpsStatus === 'disabled') {
      return {
        id: 'diag_location',
        featureName: 'Location & GPS',
        category: 'location',
        status: 'FAIL',
        lastCheckedAt: now,
        explanation: 'Device GPS / Location Services are turned off.',
        suggestedAction: 'Enable Location Services in device quick settings.',
        errorDetails: 'gps_disabled',
      };
    }

    const loc = locState.currentLocation;
    if (!loc) {
      return {
        id: 'diag_location',
        featureName: 'Location & GPS',
        category: 'location',
        status: 'WARNING',
        lastCheckedAt: now,
        explanation: 'Permission is granted, but no GPS fix has been received yet.',
        suggestedAction: 'Move near a window or open area and refresh location.',
        errorDetails: locState.gpsError ?? 'location_unavailable',
      };
    }

    const ageMs = now - loc.timestamp;
    const isStale = ageMs > LOCATION_FRESHNESS_LIMIT_MS;
    const isInaccurate = typeof loc.accuracy === 'number' && loc.accuracy > 150;

    if (isStale || isInaccurate) {
      return {
        id: 'diag_location',
        featureName: 'Location & GPS',
        category: 'location',
        status: 'WARNING',
        lastCheckedAt: now,
        explanation: isStale
          ? `Last location fix is stale (${Math.round(ageMs / 1000)}s old).`
          : `Location accuracy is low (±${Math.round(loc.accuracy ?? 0)}m).`,
        suggestedAction: 'Refresh GPS in an open area for a fresh, accurate fix.',
      };
    }

    return {
      id: 'diag_location',
      featureName: 'Location & GPS',
      category: 'location',
      status: 'PASS',
      lastCheckedAt: now,
      explanation: `Fresh GPS fix (±${Math.round(loc.accuracy ?? 0)}m, ${Math.round(ageMs / 1000)}s ago).`,
      suggestedAction: 'No action needed.',
    };
  }

  private async checkNotifications(now: number): Promise<DiagnosticItem> {
    let notifGranted = true;
    if (isAndroidNativeApp()) {
      const perms = await SurakshakNative.getPermissionStatus();
      notifGranted = perms.notifications;
    } else if (typeof Notification !== 'undefined') {
      notifGranted = Notification.permission !== 'denied';
    }

    const tts = await voiceNotificationService.checkAvailability();
    const voiceStore = useVoiceNotificationStore.getState();

    if (!notifGranted) {
      return {
        id: 'diag_notifications',
        featureName: 'Notifications & Voice TTS',
        category: 'notifications',
        status: 'FAIL',
        lastCheckedAt: now,
        explanation: 'Notification permission is denied.',
        suggestedAction: 'Enable Notifications in Android App Settings.',
        errorDetails: 'post_notifications_denied',
      };
    }

    if (!tts.available) {
      return {
        id: 'diag_notifications',
        featureName: 'Notifications & Voice TTS',
        category: 'notifications',
        status: 'WARNING',
        lastCheckedAt: now,
        explanation: 'Visual notifications work, but Text-to-Speech engine is unavailable here.',
        suggestedAction: 'Install or enable Google Text-to-Speech on Android.',
        errorDetails: voiceStore.lastError ?? 'tts_unavailable',
      };
    }

    const missingLangs = (['en', 'te', 'hi', 'mr'] as const).filter((l) => !tts.languages[l]);
    if (missingLangs.length > 0) {
      return {
        id: 'diag_notifications',
        featureName: 'Notifications & Voice TTS',
        category: 'notifications',
        status: 'WARNING',
        lastCheckedAt: now,
        explanation: `TTS is available, but voice packs may be missing for: ${missingLangs.join(', ')}.`,
        suggestedAction: 'Download missing language voices in Android Text-to-Speech settings.',
      };
    }

    return {
      id: 'diag_notifications',
      featureName: 'Notifications & Voice TTS',
      category: 'notifications',
      status: 'PASS',
      lastCheckedAt: now,
      explanation: `Notifications permitted and TTS ready (${tts.source}).`,
      suggestedAction: 'Use Test Voice Notification to verify audio output.',
    };
  }

  private async checkMicrophone(now: number): Promise<DiagnosticItem> {
    const perm = await recordingService.checkMicrophonePermission();
    if (perm === 'denied') {
      return {
        id: 'diag_microphone',
        featureName: 'Microphone & Recording',
        category: 'microphone',
        status: 'FAIL',
        lastCheckedAt: now,
        explanation: 'Microphone permission is denied.',
        suggestedAction: 'Grant Microphone permission in App Settings to record audio evidence.',
        errorDetails: 'microphone_permission_denied',
      };
    }
    if (perm === 'unavailable') {
      return {
        id: 'diag_microphone',
        featureName: 'Microphone & Recording',
        category: 'microphone',
        status: 'NOT_APPLICABLE',
        lastCheckedAt: now,
        explanation: 'Audio recording API is unavailable in this environment.',
        suggestedAction: 'Test on an Android device or modern browser.',
      };
    }
    return {
      id: 'diag_microphone',
      featureName: 'Microphone & Recording',
      category: 'microphone',
      status: perm === 'granted' ? 'PASS' : 'WARNING',
      lastCheckedAt: now,
      explanation:
        perm === 'granted'
          ? 'Microphone permission granted and recording service ready.'
          : 'Microphone permission has not been requested yet.',
      suggestedAction:
        perm === 'granted' ? 'No action needed.' : 'Tap Start Recording when ready to grant mic access.',
    };
  }

  private async checkBluetooth(now: number): Promise<DiagnosticItem> {
    if (!isAndroidNativeApp()) {
      return {
        id: 'diag_bluetooth',
        featureName: 'Bluetooth (Safety Radar)',
        category: 'bluetooth',
        status: 'NOT_APPLICABLE',
        lastCheckedAt: now,
        explanation: 'Native Bluetooth adapter checks apply only on Android devices.',
        suggestedAction: 'Verify Bluetooth on a physical Android phone.',
      };
    }
    const bt = await SurakshakNative.getBluetoothStatus();
    if (!bt.supported) {
      return {
        id: 'diag_bluetooth',
        featureName: 'Bluetooth (Safety Radar)',
        category: 'bluetooth',
        status: 'NOT_APPLICABLE',
        lastCheckedAt: now,
        explanation: 'No Bluetooth hardware detected on this device.',
        suggestedAction: 'Safety Radar mesh requires Bluetooth hardware.',
      };
    }
    if (!bt.permissionGranted) {
      return {
        id: 'diag_bluetooth',
        featureName: 'Bluetooth (Safety Radar)',
        category: 'bluetooth',
        status: 'FAIL',
        lastCheckedAt: now,
        explanation: 'Bluetooth scan/connect permission is denied.',
        suggestedAction: 'Allow Nearby Devices permission in Android App Settings.',
      };
    }
    if (!bt.enabled) {
      return {
        id: 'diag_bluetooth',
        featureName: 'Bluetooth (Safety Radar)',
        category: 'bluetooth',
        status: 'WARNING',
        lastCheckedAt: now,
        explanation: 'Bluetooth adapter is turned off.',
        suggestedAction: 'Turn on Bluetooth to use nearby Safety Radar.',
      };
    }
    return {
      id: 'diag_bluetooth',
      featureName: 'Bluetooth (Safety Radar)',
      category: 'bluetooth',
      status: 'PASS',
      lastCheckedAt: now,
      explanation: 'Bluetooth adapter is enabled and permitted (peer mesh delivery still depends on nearby peers).',
      suggestedAction: 'No action needed.',
    };
  }

  private async checkInternetAndCloud(
    now: number,
    options?: { firebaseConfigured?: boolean; firebaseSignedIn?: boolean; cloudSyncError?: string | null },
  ): Promise<DiagnosticItem> {
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!online) {
      return {
        id: 'diag_internet',
        featureName: 'Internet, API & Firebase',
        category: 'internet',
        status: 'FAIL',
        lastCheckedAt: now,
        explanation: 'Device reports offline (no network connection). Local safety features still work.',
        suggestedAction: 'Connect to Wi-Fi or mobile data to resume cloud sync.',
        errorDetails: 'offline',
      };
    }

    let apiReachable = false;
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3500);
      const res = await fetch('/api/health', { signal: controller.signal });
      clearTimeout(t);
      apiReachable = res.ok;
    } catch {
      apiReachable = false;
    }

    if (!apiReachable) {
      return {
        id: 'diag_internet',
        featureName: 'Internet, API & Firebase',
        category: 'internet',
        status: 'WARNING',
        lastCheckedAt: now,
        explanation: 'Network is connected, but backend API (/api/health) is unreachable.',
        suggestedAction: 'Check server availability or Internet access. Local features remain operational.',
        errorDetails: 'backend_unreachable',
      };
    }

    if (options?.firebaseConfigured === false) {
      return {
        id: 'diag_internet',
        featureName: 'Internet, API & Firebase',
        category: 'internet',
        status: 'WARNING',
        lastCheckedAt: now,
        explanation: 'Internet & backend API are reachable, but Firebase is NOT CONFIGURED.',
        suggestedAction: 'Configure Firebase credentials to enable Cloud Sync.',
      };
    }

    if (options?.cloudSyncError) {
      return {
        id: 'diag_internet',
        featureName: 'Internet, API & Firebase',
        category: 'internet',
        status: 'WARNING',
        lastCheckedAt: now,
        explanation: 'Internet is reachable, but Cloud Sync reported an error.',
        suggestedAction: 'Check Cloud Sync screen and authentication status.',
        errorDetails: sanitizeDiagnosticText(options.cloudSyncError),
      };
    }

    return {
      id: 'diag_internet',
      featureName: 'Internet, API & Firebase',
      category: 'internet',
      status: 'PASS',
      lastCheckedAt: now,
      explanation: 'Internet and backend API are reachable.',
      suggestedAction: 'No action needed.',
    };
  }

  private async checkStorage(now: number): Promise<DiagnosticItem> {
    let localStorageOk = false;
    try {
      const testKey = '__surakshak_diag_probe__';
      localStorage.setItem(testKey, '1');
      localStorageOk = localStorage.getItem(testKey) === '1';
      localStorage.removeItem(testKey);
    } catch {
      localStorageOk = false;
    }

    if (!localStorageOk) {
      return {
        id: 'diag_storage',
        featureName: 'Local Storage & Vault',
        category: 'storage',
        status: 'FAIL',
        lastCheckedAt: now,
        explanation: 'Local persistent storage is unavailable or full.',
        suggestedAction: 'Free up device storage space.',
        errorDetails: 'local_storage_unavailable',
      };
    }

    if (isAndroidNativeApp()) {
      const info = await SurakshakNative.getStorageInfo();
      const usableMb = Math.round(info.usableSpaceBytes / (1024 * 1024));
      if (usableMb < 50) {
        return {
          id: 'diag_storage',
          featureName: 'Local Storage & Vault',
          category: 'storage',
          status: 'WARNING',
          lastCheckedAt: now,
          explanation: `Low device storage (${usableMb} MB free).`,
          suggestedAction: 'Free up space so audio recordings can be saved.',
        };
      }
      return {
        id: 'diag_storage',
        featureName: 'Local Storage & Vault',
        category: 'storage',
        status: 'PASS',
        lastCheckedAt: now,
        explanation: `Private storage ready (${usableMb} MB free, ${info.recordingFileCount} recording file(s)).`,
        suggestedAction: 'No action needed.',
      };
    }

    return {
      id: 'diag_storage',
      featureName: 'Local Storage & Vault',
      category: 'storage',
      status: 'PASS',
      lastCheckedAt: now,
      explanation: 'Local persistence verified.',
      suggestedAction: 'No action needed.',
    };
  }

  private async checkBackgroundServices(now: number): Promise<DiagnosticItem> {
    const checkInActive = useSafetyStore.getState().checkInActive;
    const journeyActive = useLocationStore.getState().isSafeJourneyActive;

    if (isAndroidNativeApp()) {
      const [perms, svc] = await Promise.all([
        SurakshakNative.getPermissionStatus(),
        SurakshakNative.getCheckinServiceState(),
      ]);
      if (!perms.ignoringBatteryOptimizations) {
        return {
          id: 'diag_background',
          featureName: 'Background Monitoring',
          category: 'background',
          status: 'WARNING',
          lastCheckedAt: now,
          explanation: `Battery optimization is active. Foreground service running: ${svc.isRunning ? 'Yes' : 'No'}.`,
          suggestedAction: 'Allow unrestricted battery usage in Android settings for reliable background Safe Journey.',
        };
      }
      return {
        id: 'diag_background',
        featureName: 'Background Monitoring',
        category: 'background',
        status: 'PASS',
        lastCheckedAt: now,
        explanation: `Battery optimization exempt. Active Safe Check-In service: ${svc.isRunning ? 'Running' : 'Idle'}.`,
        suggestedAction: 'No action needed.',
      };
    }

    return {
      id: 'diag_background',
      featureName: 'Background Monitoring',
      category: 'background',
      status: 'PASS',
      lastCheckedAt: now,
      explanation:
        checkInActive || journeyActive
          ? 'Active journey/check-in monitoring is running in foreground session.'
          : 'No background journey currently active (idle).',
      suggestedAction: 'No action needed.',
    };
  }

  buildExportReportText(report: DiagnosticsReport): string {
    const logs = loadDiagnosticLogs().slice(0, 15);
    const payload = {
      generatedAt: new Date(report.generatedAt).toISOString(),
      deviceInfo: report.deviceInfo,
      summary: report.summary,
      checks: report.items.map((i) => ({
        feature: i.featureName,
        status: i.status,
        explanation: sanitizeDiagnosticText(i.explanation),
        error: i.errorDetails ? sanitizeDiagnosticText(i.errorDetails) : undefined,
      })),
      recentLogs: logs.map((l) => ({
        time: new Date(l.timestamp).toISOString(),
        feature: l.featureName,
        severity: l.severity,
        message: sanitizeDiagnosticText(l.message),
      })),
    };
    return JSON.stringify(payload, null, 2);
  }
}

export const diagnosticsService = new DiagnosticsService();
