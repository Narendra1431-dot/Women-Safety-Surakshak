import { Capacitor, registerPlugin } from '@capacitor/core';

export interface SurakshakNativePluginInterface {
  openDialer(options: { phone: string }): Promise<{ opened: boolean; target: string }>;
  openSmsComposer(options: {
    recipients: string[];
    body: string;
  }): Promise<{ opened: boolean; status: string; recipientCount?: number; error?: string }>;
  getPermissionStatus(): Promise<{
    fineLocation: boolean;
    backgroundLocation: boolean;
    notifications: boolean;
    ignoringBatteryOptimizations: boolean;
  }>;
  requestLocationPermissions(): Promise<{ granted: boolean }>;
  requestBackgroundLocationPermission(): Promise<{ granted: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  openBatteryOptimizationSettings(): Promise<{ opened: boolean }>;
  getCurrentLocation(): Promise<{
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp: number;
  }>;
  startSafeCheckinService(options: {
    sessionId: string;
    intervalMinutes: number;
    stationaryEnabled: boolean;
    autoEscalateConsent: boolean;
    repeatSeconds: number;
  }): Promise<{ started: boolean; error?: string }>;
  stopSafeCheckinService(): Promise<{ stopped: boolean }>;
  getCheckinServiceState(): Promise<{
    isRunning: boolean;
    sessionId: string | null;
    stationaryDurationMs: number;
    pendingAction: 'safe' | 'help' | 'cancel' | null;
  }>;
  getBluetoothStatus(): Promise<{
    supported: boolean;
    enabled: boolean;
    permissionGranted: boolean;
  }>;
  saveSecureItem(options: { key: string; value: string }): Promise<{ saved: boolean }>;
  getSecureItem(options: { key: string }): Promise<{ value: string | null }>;
  removeSecureItem(options: { key: string }): Promise<{ removed: boolean }>;
}

export const SurakshakNative = registerPlugin<SurakshakNativePluginInterface>('SurakshakNative');

export function isAndroidNativeApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
