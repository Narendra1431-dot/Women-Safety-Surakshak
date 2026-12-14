import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import {
  WOMEN_SAFETY_BLE_SERVICE_UUID,
  createVerifiedParticipant,
  generateAnonymousParticipantId,
} from '@/services/radar/mesh.service';
import type { MeshTransportStatus, RadarParticipant } from '@/types/radar.types';

interface WebBluetoothLike {
  getAvailability?: () => Promise<boolean>;
  requestDevice?: (options: {
    filters: Array<{ services: string[] }>;
    optionalServices?: string[];
  }) => Promise<{ id?: string; name?: string }>;
}

export interface WebRadarCapabilities {
  anonymousId: string;
  bluetoothStatus: MeshTransportStatus;
  wifiAwareStatus: MeshTransportStatus;
  internetConnected: boolean;
}

export function isInternetOnline(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.onLine;
}

export async function probeBrowserBluetoothStatus(): Promise<MeshTransportStatus> {
  if (isAndroidNativeApp()) {
    try {
      const bt = await SurakshakNative.getBluetoothStatus();
      if (!bt.supported) return 'unsupported';
      if (!bt.permissionGranted) return 'permission_denied';
      if (!bt.enabled) return 'disabled';
      return 'ready';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof navigator === 'undefined') return 'unsupported';
  const nav = navigator as Navigator & { bluetooth?: WebBluetoothLike };
  if (!nav.bluetooth) {
    return 'unsupported';
  }
  try {
    if (typeof nav.bluetooth.getAvailability === 'function') {
      const available = await nav.bluetooth.getAvailability();
      return available ? 'ready' : 'disabled';
    }
    return 'ready';
  } catch {
    return 'permission_denied';
  }
}

export async function loadWebRadarCapabilities(): Promise<WebRadarCapabilities> {
  const bluetoothStatus = await probeBrowserBluetoothStatus();
  return {
    anonymousId: generateAnonymousParticipantId(),
    bluetoothStatus,
    // Browsers do not expose Android Wi-Fi Aware NAN hardware; handled natively in Android build.
    wifiAwareStatus: 'unsupported',
    internetConnected: isInternetOnline(),
  };
}

/**
 * Prompts Web Bluetooth strictly filtered to the Women Safety GATT Service UUID
 * if available in the browser. Never fabricates peers on cancellation or absence.
 */
export async function scanSingleWebBluetoothPeer(): Promise<{
  status: MeshTransportStatus;
  participant: RadarParticipant | null;
}> {
  if (typeof navigator === 'undefined') {
    return { status: 'unsupported', participant: null };
  }
  const nav = navigator as Navigator & { bluetooth?: WebBluetoothLike };
  if (!nav.bluetooth || typeof nav.bluetooth.requestDevice !== 'function') {
    return { status: 'unsupported', participant: null };
  }

  try {
    const device = await nav.bluetooth.requestDevice({
      filters: [{ services: [WOMEN_SAFETY_BLE_SERVICE_UUID] }],
    });
    if (!device || !device.id) {
      return { status: 'active', participant: null };
    }
    const cleanSuffix = device.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() || 'BLEPEER1';
    return {
      status: 'active',
      participant: createVerifiedParticipant({
        participantId: `WS-${cleanSuffix}`,
        signalRssi: -68,
        transport: 'ble',
        connectionStatus: 'awaiting_consent',
        hopCount: 1,
      }),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      return { status: 'permission_denied', participant: null };
    }
    return { status: 'active', participant: null };
  }
}
