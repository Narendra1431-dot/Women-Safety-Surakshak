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

export type NativeBatteryHealth =
  | 'GOOD'
  | 'OVERHEAT'
  | 'DEAD'
  | 'OVER_VOLTAGE'
  | 'COLD'
  | 'UNSPECIFIED_FAILURE'
  | 'UNAVAILABLE';

export interface NativeBatteryStatusPayload {
  supported: boolean;
  levelPercent: number | null;
  isCharging: boolean;
  isPowerSaveMode: boolean;
  batteryHealth?: NativeBatteryHealth | null;
  temperatureCelsius?: number | null;
  deviceManufacturer?: string | null;
  deviceModel?: string | null;
}

export interface SurakshakNativePluginInterface {
  moveTaskToBack(): Promise<{ moved: boolean }>;
  getTelephonyPermissionStatus(): Promise<{
    telephonySupported: boolean;
    sendSmsGranted: boolean;
    callPhoneGranted: boolean;
  }>;
  requestSmsPermission(): Promise<{ granted: boolean }>;
  requestCallPermission(): Promise<{ granted: boolean }>;
  sendDirectSms(options: {
    incidentId: string;
    recipients: string[];
    message: string;
  }): Promise<{
    status: 'SENDING' | 'SENT' | 'FAILED' | 'PERMISSION_REQUIRED';
    sentRecipients?: string[];
    deduplicatedRecipients?: string[];
    failedRecipients?: string[];
    error?: string;
  }>;
  placeDirectCall(options: { phone: string; incidentId: string; allowDialerFallback?: boolean }): Promise<{
    opened: boolean;
    status: 'CALL_INITIATED' | 'DIALER_OPENED' | 'DEDUPLICATED' | 'FAILED' | 'PERMISSION_REQUIRED' | 'DEVICE_UNSUPPORTED';
    target?: string;
    error?: string;
  }>;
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
  speakText(options: {
    text: string;
    lang: string;
    rate?: number;
    pitch?: number;
    voiceGender?: 'female' | 'male';
    volume?: number;
    queueMode?: 'flush' | 'add';
    utteranceId?: string;
  }): Promise<{ queued: boolean; initializing?: boolean; fallbackUsed?: boolean; utteranceId?: string }>;
  stopSpeaking(): Promise<{ stopped: boolean }>;
  checkTtsAvailability(): Promise<{
    available: boolean;
    initialized: boolean;
    languages: { en: boolean; te: boolean; hi: boolean; mr: boolean };
    voiceCount: number;
  }>;
  startAudioRecording(): Promise<{
    started: boolean;
    recordingId?: string;
    filename?: string;
    localPath?: string;
    mimeType?: string;
    error?: string;
  }>;
  stopAudioRecording(): Promise<{
    stopped: boolean;
    recordingId: string;
    filename: string;
    localPath: string;
    sizeBytes: number;
    durationMs: number;
    mimeType: string;
  }>;
  playAudioFile(options: { localPath: string; positionMs?: number }): Promise<{
    playing: boolean;
    durationMs?: number;
    error?: string;
  }>;
  pauseAudioPlayback(): Promise<{ paused: boolean; positionMs?: number }>;
  resumeAudioPlayback(): Promise<{ playing: boolean; positionMs?: number }>;
  seekAudioPlayback(options: { positionMs: number }): Promise<{
    seeked: boolean;
    positionMs?: number;
    durationMs?: number;
  }>;
  stopAudioPlayback(): Promise<{ stopped: boolean }>;
  getAudioPlaybackState(): Promise<{ isPlaying: boolean; positionMs: number; durationMs: number }>;
  deleteAudioFile(options: { localPath: string }): Promise<{ deleted: boolean; error?: string }>;
  getStorageInfo(): Promise<{
    recordingsDir: string;
    recordingFileCount: number;
    usableSpaceBytes: number;
    totalSpaceBytes: number;
  }>;
  startSpeechRecognition(options: {
    lang?: string;
    language?: string;
    continuous?: boolean;
    interimResults?: boolean;
  }): Promise<{ started: boolean; error?: string }>;
  stopSpeechRecognition(): Promise<{ stopped: boolean }>;
  startVoiceNoteRecording(options?: Record<string, unknown>): Promise<{
    started: boolean;
    recordingId?: string;
    error?: string;
  }>;
  transcribeAudioFile(options: {
    localPath?: string;
    path?: string;
    language?: string;
  }): Promise<{
    transcript?: string;
    text?: string;
    confidence?: number;
    error?: string;
  }>;
  startFakeCallRingtone(options?: { volume?: number }): Promise<{
    started: boolean;
    ringerMode?: 'normal' | 'vibrate' | 'silent';
    dndActive?: boolean;
    reason?: string;
  }>;
  stopFakeCallRingtone(): Promise<{ stopped: boolean }>;
  setSpeakerphoneOn(options: { enabled: boolean }): Promise<{ speaker: boolean }>;
  releaseAudioResources(): Promise<{ released: boolean }>;
  getBluetoothStatus(): Promise<{
    supported: boolean;
    enabled: boolean;
    permissionGranted: boolean;
    advertisePermissionGranted?: boolean;
    scannerAvailable?: boolean;
    blePeripheralSupported?: boolean;
    multipleAdvSupported?: boolean;
    leCodedPhySupported?: boolean;
    le2MPhySupported?: boolean;
    locationPermissionGranted?: boolean;
    locationServicesEnabled?: boolean;
  }>;
  getBatteryStatus(): Promise<NativeBatteryStatusPayload>;
  showEmergencyNotification(options: {
    sosEventId: string;
    title: string;
    preview: string;
  }): Promise<{ shown: boolean; status: string }>;
  requestBluetoothPermission(): Promise<{ granted: boolean }>;
  startBleRadarScan(options?: {
    scanMode?: 'low_latency' | 'balanced' | 'low_power';
    scanWindowMs?: number;
  }): Promise<{ started: boolean; status: string; error?: string }>;
  stopBleRadarScan(): Promise<{ stopped: boolean }>;
  startBleAdvertising(options?: { participantId?: string }): Promise<{
    advertising: boolean;
    status: string;
    error?: string;
  }>;
  stopBleAdvertising(): Promise<{ stopped: boolean }>;
  sendBleRadarPacket(options: { address: string; payload: string }): Promise<{
    sent: boolean;
    status: string;
    ack?: boolean;
    receivedByPeerApp?: boolean;
    chunks?: number;
    mtu?: number;
    error?: string;
  }>;
  saveSecureItem(options: { key: string; value: string }): Promise<{ saved: boolean }>;
  getSecureItem(options: { key: string }): Promise<{ value: string | null }>;
  removeSecureItem(options: { key: string }): Promise<{ removed: boolean }>;
  fetchNearbyPlacesNative(options: {
    latitude: number;
    longitude: number;
    radiusMeters?: number;
  }): Promise<{
    source: string;
    rawJson?: string;
    places?: Array<{
      id: string;
      name: string;
      address: string;
      latitude: number;
      longitude: number;
      category: string;
      source: 'openstreetmap';
    }>;
    lastHttpStatus?: number;
  }>;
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
    eventName: 'onVoiceNoteTranscription',
    listenerFunc: (data: {
      recordingId: string;
      transcript: string;
      isFinal: boolean;
      confidence: number;
    }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onVoiceNoteProgress',
    listenerFunc: (data: { recordingId: string; durationSeconds: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onVoiceNoteComplete',
    listenerFunc: (data: {
      recordingId: string;
      localPath: string;
      durationSeconds: number;
      sizeBytes: number;
      mimeType: string;
    }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onVoiceNoteError',
    listenerFunc: (data: { recordingId: string; error: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechRecognitionResult',
    listenerFunc: (data: {
      transcript: string;
      isFinal: boolean;
      confidence: number;
      language: string;
    }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechRecognitionError',
    listenerFunc: (data: { error: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechRecognitionStart' | 'onSpeechRecognitionEnd',
    listenerFunc: (data: Record<string, unknown>) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechError',
    listenerFunc: (data: { code: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onTtsState',
    listenerFunc: (data: { state: 'speaking' | 'done' | 'error'; utteranceId?: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onAudioPlaybackState',
    listenerFunc: (data: {
      state: 'playing' | 'paused' | 'completed' | 'stopped' | 'error';
      localPath?: string;
      positionMs?: number;
      durationMs?: number;
      code?: number;
      extra?: number;
    }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onBatteryStateChanged',
    listenerFunc: (data: NativeBatteryStatusPayload) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onBluetoothStateChanged',
    listenerFunc: (data: { supported: boolean; enabled: boolean }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onBlePeerDiscovered',
    listenerFunc: (data: {
      participantId: string;
      address: string;
      rssi: number;
      deviceCategory?: 'surakshak_user' | 'normal_bluetooth';
      bleToken?: string | null;
    }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onBleScanError',
    listenerFunc: (data: { code: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onBleScanTimeout',
    listenerFunc: (data: { timedOut: boolean }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onBleAlertReceived',
    listenerFunc: (data: {
      fromAddress: string;
      payload: string;
      receivedAt: number;
    }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSmsDeliveryStatus',
    listenerFunc: (data: {
      incidentId: string;
      phone: string;
      status: 'SENT' | 'DELIVERY_CONFIRMED' | 'FAILED';
      resultCode?: number;
    }) => void,
  ): Promise<PluginListenerHandle>;
}

export const SurakshakNative = registerPlugin<SurakshakNativePluginInterface>('SurakshakNative');

export function isAndroidNativeApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
