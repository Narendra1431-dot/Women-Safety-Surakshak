import { Capacitor, type PluginListenerHandle, registerPlugin } from '@capacitor/core';

export interface NativeLocationPayload {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  speed?: number | null;
  timestamp: number;
  provider?: string;
  source?: 'live_gps' | 'last_known';
}

export interface NativeMotionPayload {
  state: 'walking' | 'running' | 'stationary' | 'unknown';
  confidence: number;
  cadenceHz: number;
  rmsAccel: number;
  sensorAvailable: boolean;
  isVehicleLikely: boolean;
  timestamp: number;
}

export interface SurakshakNativePluginInterface {
  moveTaskToBack(): Promise<{ moved: boolean }>;
  openDialer(options: { phone: string }): Promise<{
    opened: boolean;
    status: 'dialer_opened' | 'dialer_unavailable' | 'invalid_number';
    target?: string;
    error?: string;
  }>;
  openSmsComposer(options: {
    recipients: string[];
    body: string;
  }): Promise<{ opened: boolean; status: string; recipientCount?: number; error?: string }>;
  shareText(options: { title: string; text: string }): Promise<{ shared: boolean; error?: string }>;
  getPermissionStatus(): Promise<{
    fineLocation: boolean;
    coarseLocation?: boolean;
    backgroundLocation: boolean;
    notifications: boolean;
    microphone?: boolean;
    ignoringBatteryOptimizations: boolean;
    gpsEnabled?: boolean;
    networkLocationEnabled?: boolean;
  }>;
  requestLocationPermissions(): Promise<{ granted: boolean }>;
  requestBackgroundLocationPermission(): Promise<{ granted: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  requestMicrophonePermission(): Promise<{ granted: boolean }>;
  openBatteryOptimizationSettings(): Promise<{ opened: boolean }>;
  openAppSettings(): Promise<{ opened: boolean }>;
  getCurrentLocation(): Promise<NativeLocationPayload>;
  startLocationWatch(): Promise<{ watching: boolean }>;
  stopLocationWatch(): Promise<{ watching: boolean }>;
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
  getMotionCapabilities(): Promise<{ sensorAvailable: boolean }>;
  startMotionDetection(): Promise<{ started: boolean; sensorAvailable: boolean }>;
  stopMotionDetection(): Promise<{ stopped: boolean }>;
  updateMotionGpsSpeed(options: { speedMps: number | null }): Promise<{ updated: boolean }>;
  speakText(options: { text: string; lang: string }): Promise<{ queued: boolean }>;
  stopSpeaking(): Promise<{ stopped: boolean }>;
  startSpeechRecognition(options: { lang: string }): Promise<{ started: boolean; error?: string }>;
  stopSpeechRecognition(): Promise<{ stopped: boolean }>;
  setSpeakerphoneOn(options: { enabled: boolean }): Promise<{ speaker: boolean }>;
  releaseAudioResources(): Promise<{ released: boolean }>;
  getBluetoothStatus(): Promise<{
    supported: boolean;
    enabled: boolean;
    permissionGranted: boolean;
  }>;
  saveSecureItem(options: { key: string; value: string }): Promise<{ saved: boolean }>;
  getSecureItem(options: { key: string }): Promise<{ value: string | null }>;
  removeSecureItem(options: { key: string }): Promise<{ removed: boolean }>;
  addListener(
    eventName: 'onNativeLocation',
    listenerFunc: (data: NativeLocationPayload) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onNativeLocationError',
    listenerFunc: (data: { status: string; message: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onMotionState',
    listenerFunc: (data: NativeMotionPayload) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechResult',
    listenerFunc: (data: { text: string; isFinal: boolean }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechError',
    listenerFunc: (data: { code: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onTtsState',
    listenerFunc: (data: { state: 'speaking' | 'done' | 'error' }) => void,
  ): Promise<PluginListenerHandle>;
}

export const SurakshakNative = registerPlugin<SurakshakNativePluginInterface>('SurakshakNative');

export function isAndroidNativeApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
