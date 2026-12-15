import { create } from 'zustand';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { useAlertHistoryStore } from '@/stores/alert-history.store';
import { useBatteryStore } from '@/stores/battery.store';
import {
  DEFAULT_MESH_ALERT_MESSAGE,
  dispatchHybridEmergencyAlert,
} from '@/services/radar/emergency.service';
import {
  BleReplayGuard,
  parseBleEmergencyPayload,
  signBleEmergencyPayload,
  verifyBleEmergencyPayload,
} from '@/services/radar/ble-protocol';
import {
  canSendConsentedMessage,
  deriveParticipantBearing,
  generateAnonymousParticipantId,
} from '@/services/radar/mesh.service';
import {
  isInternetOnline,
  loadWebRadarCapabilities,
  scanSingleWebBluetoothPeer,
} from '@/services/radar/radar.service';
import type {
  MeshEmergencyRecord,
  MeshTransportStatus,
  RadarParticipant,
  RadarScanState,
} from '@/types/radar.types';
import type { EmergencyContact, Language } from '@/types/user.types';

const RADAR_HISTORY_STORAGE_KEY = 'ws_radar_alert_history';
const MAX_ALERT_HISTORY = 20;
const blePeerAddresses = new Map<string, string>();
const bleReplayGuard = new BleReplayGuard();
const STALE_PEER_MS = 60_000;
let bleListenerAttached = false;

function loadStoredAlertHistory(): MeshEmergencyRecord[] {
  try {
    const raw = localStorage.getItem(RADAR_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MeshEmergencyRecord[]) : [];
  } catch {
    return [];
  }
}

function saveStoredAlertHistory(history: MeshEmergencyRecord[]): void {
  try {
    localStorage.setItem(RADAR_HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, MAX_ALERT_HISTORY)));
  } catch {
    // ignore storage quota errors
  }
}

export type BlePeerDeliveryState =
  | 'discovered'
  | 'connecting'
  | 'connected'
  | 'sending'
  | 'received'
  | 'acknowledged'
  | 'failed';

export interface ReceivedBleAlert {
  id: string;
  fromAddress: string;
  senderId: string;
  message: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  timestamp: number;
  incidentId?: string | null;
}

interface RadarState {
  anonymousId: string;
  scanState: RadarScanState;
  bluetoothStatus: MeshTransportStatus;
  wifiAwareStatus: MeshTransportStatus;
  internetConnected: boolean;
  shareLocationEnabled: boolean;
  relayEnabled: boolean;
  participants: RadarParticipant[];
  activeAlert: MeshEmergencyRecord | null;
  alertHistory: MeshEmergencyRecord[];
  receivedAlerts: ReceivedBleAlert[];
  bleDeliveryNote: string | null;
  blePeripheralSupported: boolean | null;
  leCodedPhySupported: boolean | null;
  peerDeliveryStates: Record<string, BlePeerDeliveryState>;
  customMessage: string;
  lastError: string | null;
  lastAlertTapAt: number;

  initializeRadar: () => Promise<void>;
  startRadar: () => Promise<void>;
  stopRadar: () => void;
  setInternetConnected: (online: boolean) => void;
  setShareLocationEnabled: (enabled: boolean) => void;
  setRelayEnabled: (enabled: boolean) => void;
  setCustomMessage: (message: string) => void;
  rotateAnonymousId: () => void;
  pairViaWebBluetooth: () => Promise<void>;
  requestPeerConnection: (participantId: string) => void;
  respondPeerConnection: (participantId: string, accepted: boolean) => void;
  receivePeerAck: (alertId: string) => void;
  sendDirectPeerAlert: (params: {
    participantId: string;
    language: Language;
    latitude: number | null;
    longitude: number | null;
    accuracy?: number | null;
  }) => Promise<void>;
  sendConsentedPeerMessage: (params: {
    participantId: string;
    text: string;
  }) => Promise<{ sent: boolean; reason?: string }>;
  sendEmergencyAlert: (params: {
    senderName: string;
    language: Language;
    latitude: number | null;
    longitude: number | null;
    accuracy?: number | null;
    contacts: EmergencyContact[];
  }) => void;
  cancelActiveAlert: () => void;
}

export const useRadarStore = create<RadarState>((set, get) => ({
  anonymousId: generateAnonymousParticipantId(),
  scanState: 'idle',
  bluetoothStatus: 'unsupported',
  wifiAwareStatus: 'unsupported',
  internetConnected: isInternetOnline(),
  shareLocationEnabled: false,
  relayEnabled: true,
  participants: [],
  activeAlert: null,
  alertHistory: loadStoredAlertHistory(),
  receivedAlerts: [],
  bleDeliveryNote: null,
  blePeripheralSupported: null,
  leCodedPhySupported: null,
  peerDeliveryStates: {},
  customMessage: DEFAULT_MESH_ALERT_MESSAGE,
  lastError: null,
  lastAlertTapAt: 0,

  initializeRadar: async (): Promise<void> => {
    const caps = await loadWebRadarCapabilities();
    set((state) => ({
      anonymousId: state.anonymousId || caps.anonymousId,
      bluetoothStatus: caps.bluetoothStatus,
      wifiAwareStatus: caps.wifiAwareStatus,
      internetConnected: caps.internetConnected,
    }));
  },

  startRadar: async (): Promise<void> => {
    if (isAndroidNativeApp()) {
      const bt = await SurakshakNative.getBluetoothStatus();
      if (!bt.permissionGranted) {
        await SurakshakNative.requestBluetoothPermission();
      }
      if (!bleListenerAttached) {
        bleListenerAttached = true;
        void SurakshakNative.addListener('onBluetoothStateChanged', (ev) => {
          if (!ev.enabled) {
            set({
              bluetoothStatus: 'disabled',
              scanState: 'idle',
              lastError: 'Bluetooth turned off. Enable Bluetooth on both phones to discover nearby Surakshak peers.',
            });
          } else {
            set({
              bluetoothStatus: 'ready',
              lastError: null,
            });
          }
        });
        void SurakshakNative.addListener('onBleScanError', (ev) => {
          set({
            lastError: `BLE scan error (code ${ev.code}). Ensure Bluetooth & Location services are enabled.`,
          });
        });
        void SurakshakNative.addListener('onBlePeerDiscovered', (peer) => {
          const category = peer.deviceCategory ?? 'surakshak_user';
          if (category === 'surakshak_user' && peer.address) {
            blePeerAddresses.set(peer.participantId, peer.address);
          }
          set((state) => {
            const existing = state.participants.find((p) => p.participantId === peer.participantId);
            const strength = peer.rssi >= -62 ? 'strong' : peer.rssi >= -78 ? 'medium' : 'weak';
            const approxMeters = Math.max(
              1,
              Math.min(250, Math.round(Math.pow(10, (-59 - peer.rssi) / 24))),
            );
            if (existing) {
              return {
                participants: state.participants.map((p) =>
                  p.participantId === peer.participantId
                    ? {
                        ...p,
                        signalRssi: peer.rssi,
                        signalStrengthLabel: strength,
                        approxMeters,
                        lastSeenAt: Date.now(),
                      }
                    : p,
                ),
              };
            }
            // Cap normal_bluetooth entries at 20 to protect battery and React rendering
            if (
              category === 'normal_bluetooth' &&
              state.participants.filter((p) => p.deviceCategory === 'normal_bluetooth').length >= 20
            ) {
              return state;
            }
            return {
              peerDeliveryStates: {
                ...state.peerDeliveryStates,
                [peer.participantId]: state.peerDeliveryStates[peer.participantId] ?? 'discovered',
              },
              participants: [
                ...state.participants,
                {
                  participantId: peer.participantId,
                  deviceCategory: category,
                  signalRssi: peer.rssi,
                  signalStrengthLabel: strength,
                  approxMeters,
                  transport: 'ble',
                  connectionStatus: category === 'normal_bluetooth' ? 'discovered' : 'awaiting_consent',
                  consentApproved: false,
                  hopCount: 1,
                  bearingDegrees: deriveParticipantBearing(peer.participantId),
                  lastSeenAt: Date.now(),
                },
              ],
            };
          });
        });
        void SurakshakNative.addListener('onBleAlertReceived', (ev) => {
          const parsed = parseBleEmergencyPayload(ev.payload);
          if (parsed) {
            const integrity = verifyBleEmergencyPayload(parsed);
            if (!integrity.valid) return;
            if (!bleReplayGuard.accept(parsed.alertId, parsed.timestamp)) return;
          }
          const rxItem: ReceivedBleAlert = {
            id: parsed?.alertId ?? `ble_rx_${ev.fromAddress}_${ev.receivedAt}`,
            fromAddress: ev.fromAddress,
            senderId: parsed?.senderId ?? ev.fromAddress,
            message: parsed?.message ?? ev.payload,
            latitude: parsed?.latitude ?? null,
            longitude: parsed?.longitude ?? null,
            accuracy: parsed?.accuracy ?? null,
            timestamp: parsed?.timestamp ?? ev.receivedAt,
            incidentId: parsed?.incidentId ?? null,
          };
          set((state) => ({
            receivedAlerts: [
              rxItem,
              ...state.receivedAlerts.filter((a) => a.id !== rxItem.id),
            ].slice(0, MAX_ALERT_HISTORY),
          }));
          useAlertHistoryStore.getState().logAlert({
            type: 'radar_emergency',
            title: `BLE Emergency Alert from ${rxItem.senderId}`,
            description: rxItem.message,
            relatedId: rxItem.id,
            location:
              rxItem.latitude !== null && rxItem.longitude !== null
                ? { latitude: rxItem.latitude, longitude: rxItem.longitude }
                : null,
            deliveryStatus: 'confirmed',
            dedupeKey: `ble_rx_${ev.fromAddress}_${Math.floor(ev.receivedAt / 5000)}`,
            language: 'en',
          });
        });
        void SurakshakNative.addListener('onBleScanTimeout', () => {
          const cutoff = Date.now() - STALE_PEER_MS;
          set((state) => ({
            participants: state.participants.filter((p) => p.lastSeenAt >= cutoff),
          }));
          if (get().scanState === 'scanning') {
            const policy = useBatteryStore.getState().policy;
            window.setTimeout(() => {
              if (get().scanState === 'scanning') {
                const p = useBatteryStore.getState().policy;
                void SurakshakNative.startBleRadarScan({
                  scanMode: p.bleScanMode,
                  scanWindowMs: p.bleScanWindowMs,
                }).catch(() => undefined);
              }
            }, policy.bleScanRestartDelayMs);
          }
        });
      }
      const postPermBt = await SurakshakNative.getBluetoothStatus();
      if (!postPermBt.supported) {
        set({
          bluetoothStatus: 'unsupported',
          scanState: 'idle',
          lastError: 'Bluetooth Low Energy is not supported on this device.',
        });
        return;
      }
      if (!postPermBt.enabled) {
        set({
          bluetoothStatus: 'disabled',
          scanState: 'idle',
          lastError: 'Bluetooth is turned off. Enable Bluetooth on both phones to discover nearby Surakshak peers.',
        });
        return;
      }
      const policy = useBatteryStore.getState().policy;
      const scanRes = await SurakshakNative.startBleRadarScan({
        scanMode: policy.bleScanMode,
        scanWindowMs: policy.bleScanWindowMs,
      });
      const advRes = await SurakshakNative.startBleAdvertising({ participantId: get().anonymousId }).catch(
        () => ({ advertising: false, status: 'error', error: 'advertise_failed' }),
      );
      const peripheralSupported = postPermBt.blePeripheralSupported ?? advRes.advertising;
      set({
        bluetoothStatus: scanRes.started
          ? 'active'
          : (scanRes.status as MeshTransportStatus) || 'disabled',
        wifiAwareStatus: 'unsupported',
        internetConnected: isInternetOnline(),
        scanState: scanRes.started ? 'scanning' : 'idle',
        blePeripheralSupported: peripheralSupported,
        leCodedPhySupported: postPermBt.leCodedPhySupported ?? false,
        lastError:
          scanRes.error ??
          (!peripheralSupported
            ? 'Scanning active (this device does not support BLE peripheral advertising; it can still scan & send to nearby advertising phones).'
            : !advRes.advertising && advRes.error
              ? `BLE advertising: ${advRes.error}`
              : null),
      });
      return;
    }

    const caps = await loadWebRadarCapabilities();
    set({
      bluetoothStatus: caps.bluetoothStatus === 'ready' ? 'active' : caps.bluetoothStatus,
      wifiAwareStatus: caps.wifiAwareStatus,
      internetConnected: caps.internetConnected,
      scanState: 'scanning',
      lastError: null,
    });
  },

  stopRadar: (): void => {
    if (isAndroidNativeApp()) {
      void SurakshakNative.stopBleRadarScan().catch(() => undefined);
      void SurakshakNative.stopBleAdvertising().catch(() => undefined);
    }
    set((state) => ({
      scanState: 'idle',
      bluetoothStatus: state.bluetoothStatus === 'active' ? 'ready' : state.bluetoothStatus,
      participants: [],
      lastAlertTapAt: 0,
    }));
  },

  setInternetConnected: (online: boolean): void => {
    set({ internetConnected: online });
  },

  setShareLocationEnabled: (enabled: boolean): void => {
    set({ shareLocationEnabled: enabled });
  },

  setRelayEnabled: (enabled: boolean): void => {
    set({ relayEnabled: enabled });
  },

  setCustomMessage: (message: string): void => {
    set({ customMessage: message });
  },

  rotateAnonymousId: (): void => {
    set({ anonymousId: generateAnonymousParticipantId() });
  },

  pairViaWebBluetooth: async (): Promise<void> => {
    const { status, participant } = await scanSingleWebBluetoothPeer();
    set((state) => {
      if (!participant) {
        return { bluetoothStatus: status };
      }
      const exists = state.participants.some((p) => p.participantId === participant.participantId);
      return {
        bluetoothStatus: status,
        participants: exists ? state.participants : [participant, ...state.participants],
      };
    });
  },

  requestPeerConnection: (participantId: string): void => {
    set((state) => ({
      participants: state.participants.map((p) => {
        if (p.participantId !== participantId) return p;
        if (p.deviceCategory === 'normal_bluetooth') return p;
        if (p.connectionStatus === 'requested' || p.connectionStatus === 'connected') return p;
        return { ...p, connectionStatus: 'requested' };
      }),
    }));
  },

  respondPeerConnection: (participantId: string, accepted: boolean): void => {
    set((state) => ({
      participants: state.participants.map((p) => {
        if (p.participantId !== participantId) return p;
        if (p.deviceCategory === 'normal_bluetooth') return p;
        return {
          ...p,
          connectionStatus: accepted ? 'connected' : 'declined',
          consentApproved: accepted,
        };
      }),
    }));
  },

  receivePeerAck: (alertId: string): void => {
    set((state) => {
      const nextHistory = state.alertHistory.map((item) =>
        item.alertId === alertId
          ? { ...item, ackStatus: 'delivered' as const, ackCount: item.ackCount + 1 }
          : item,
      );
      saveStoredAlertHistory(nextHistory);
      const nextActive =
        state.activeAlert && state.activeAlert.alertId === alertId
          ? {
              ...state.activeAlert,
              ackStatus: 'delivered' as const,
              ackCount: state.activeAlert.ackCount + 1,
            }
          : state.activeAlert;
      return {
        activeAlert: nextActive,
        alertHistory: nextHistory,
      };
    });
  },

  sendConsentedPeerMessage: async ({ participantId, text }): Promise<{ sent: boolean; reason?: string }> => {
    const state = get();
    const peer = state.participants.find((p) => p.participantId === participantId);
    if (!canSendConsentedMessage(peer)) {
      return { sent: false, reason: 'consent_required' };
    }
    const cleanText = text.trim();
    if (!cleanText) {
      return { sent: false, reason: 'empty_message' };
    }
    if (isAndroidNativeApp()) {
      const addr = blePeerAddresses.get(participantId);
      if (!addr) return { sent: false, reason: 'peer_address_unavailable' };
      const payload = JSON.stringify(
        signBleEmergencyPayload({
          type: 'SURAKSHAK_BLE_SOS',
          alertId: `msg_${Date.now()}_${state.anonymousId}`,
          senderId: state.anonymousId,
          message: cleanText,
          latitude: null,
          longitude: null,
          accuracy: null,
          timestamp: Date.now(),
        }),
      );
      const res = await SurakshakNative.sendBleRadarPacket({ address: addr, payload });
      return { sent: res.sent, reason: res.error };
    }
    return { sent: false, reason: 'native_ble_required' };
  },

  sendDirectPeerAlert: async ({
    participantId,
    language,
    latitude,
    longitude,
    accuracy = null,
  }): Promise<void> => {
    const now = Date.now();
    const state = get();
    const targetPeer = state.participants.find((p) => p.participantId === participantId);
    if (targetPeer?.deviceCategory === 'normal_bluetooth') {
      set({
        bleDeliveryNote: `Cannot send Surakshak alert to anonymous Normal Bluetooth device ${participantId}.`,
      });
      return;
    }
    const alertId = `alert_${now}_${state.anonymousId}`;
    const emergencyMsg = 'I am here. I need emergency help. Please contact me and help.';
    const payload = JSON.stringify(
      signBleEmergencyPayload({
        type: 'SURAKSHAK_BLE_SOS',
        alertId,
        incidentId: alertId,
        senderId: state.anonymousId,
        message: emergencyMsg,
        latitude,
        longitude,
        accuracy,
        timestamp: now,
      }),
    );

    set((state) => ({
      bleDeliveryNote: `Connecting & sending emergency message + location to ${participantId}...`,
      peerDeliveryStates: { ...state.peerDeliveryStates, [participantId]: 'sending' },
    }));

    if (isAndroidNativeApp()) {
      const addr = blePeerAddresses.get(participantId);
      if (!addr) {
        set((state) => ({
          bleDeliveryNote: `Peer ${participantId} BLE address unavailable. Rescan Radar and try again.`,
          peerDeliveryStates: { ...state.peerDeliveryStates, [participantId]: 'failed' },
        }));
        return;
      }
      try {
        const res = await SurakshakNative.sendBleRadarPacket({ address: addr, payload });
        if (res.sent && res.ack) {
          get().receivePeerAck(alertId);
          set((state) => ({
            bleDeliveryNote: `ACKNOWLEDGED by ${participantId} (${res.chunks ?? 1} packet(s), MTU ${res.mtu ?? 23}).`,
            peerDeliveryStates: { ...state.peerDeliveryStates, [participantId]: 'acknowledged' },
          }));
        } else if (res.sent) {
          set((state) => ({
            bleDeliveryNote: `RECEIVED by ${participantId} GATT (${res.chunks ?? 1} packet(s), MTU ${res.mtu ?? 23}), awaiting app-level acknowledgement.`,
            peerDeliveryStates: { ...state.peerDeliveryStates, [participantId]: 'received' },
          }));
        } else {
          set((state) => ({
            bleDeliveryNote: `FAILED sending to ${participantId}: ${res.error ?? res.status}`,
            peerDeliveryStates: { ...state.peerDeliveryStates, [participantId]: 'failed' },
          }));
        }
      } catch (err) {
        set((state) => ({
          bleDeliveryNote: `FAILED sending to ${participantId}: ${err instanceof Error ? err.message : 'BLE error'}`,
          peerDeliveryStates: { ...state.peerDeliveryStates, [participantId]: 'failed' },
        }));
      }
    } else {
      set((state) => ({
        bleDeliveryNote: `Browser mode: native Android BLE GATT required to transmit to ${participantId}.`,
        peerDeliveryStates: { ...state.peerDeliveryStates, [participantId]: 'failed' },
      }));
    }

    useAlertHistoryStore.getState().logAlert({
      type: 'radar_emergency',
      title: `Direct BLE Alert to ${participantId}`,
      description: emergencyMsg,
      relatedId: alertId,
      location: latitude !== null && longitude !== null ? { latitude, longitude } : null,
      deliveryStatus: 'handoff_started',
      dedupeKey: `radar_direct_${alertId}`,
      language,
    });
  },

  sendEmergencyAlert: ({
    senderName,
    language,
    latitude,
    longitude,
    accuracy = null,
    contacts,
  }): void => {
    const now = Date.now();
    const state = get();
    if (now - state.lastAlertTapAt < 800 && state.activeAlert?.ackStatus === 'pending') {
      return;
    }
    const alertId = `alert_${now}_${state.anonymousId}`;
    const record = dispatchHybridEmergencyAlert({
      alertId,
      anonymousId: state.anonymousId,
      senderName,
      language,
      message: state.customMessage,
      shareLocation: state.shareLocationEnabled,
      latitude,
      longitude,
      contacts,
      discoveredPeerCount: state.participants.length,
    });
    const nextHistory = [record, ...state.alertHistory].slice(0, MAX_ALERT_HISTORY);
    saveStoredAlertHistory(nextHistory);
    set({ activeAlert: record, alertHistory: nextHistory, lastAlertTapAt: now });

    if (isAndroidNativeApp()) {
      const targetPeers = state.participants.filter(
        (p) => p.consentApproved || p.connectionStatus === 'connected',
      );
      const bleTargets = targetPeers.length > 0 ? targetPeers : state.participants;
      const blePayload = JSON.stringify(
        signBleEmergencyPayload({
          type: 'SURAKSHAK_BLE_SOS',
          alertId,
          incidentId: alertId,
          senderId: state.anonymousId,
          message: 'I am here. I need emergency help. Please contact me and help.',
          latitude: state.shareLocationEnabled ? latitude : null,
          longitude: state.shareLocationEnabled ? longitude : null,
          accuracy: state.shareLocationEnabled ? accuracy : null,
          timestamp: Date.now(),
        }),
      );
      for (const peer of bleTargets) {
        const addr = blePeerAddresses.get(peer.participantId);
        if (!addr) continue;
        void SurakshakNative.sendBleRadarPacket({ address: addr, payload: blePayload })
          .then((res) => {
            if (res.sent && res.ack) {
              get().receivePeerAck(alertId);
            }
          })
          .catch(() => undefined);
      }
    }

    // Bug 10: mirror radar emergency into the unified alert history
    useAlertHistoryStore
      .getState()
      .logAlert({
        type: 'radar_emergency',
        title: 'Radar Emergency Alert Sent',
        description: `Mesh alert broadcast to ${state.participants.length} nearby participant(s).`,
        relatedId: alertId,
        location:
          latitude !== null && longitude !== null
            ? { latitude, longitude }
            : null,
        contactsSummary: contacts.length > 0 ? `${contacts.length} contact(s) notified` : null,
        // 'confirmed' only when real verified dispatch happened (online + SMS recipients);
        // otherwise reflect the honest mesh handoff state.
        deliveryStatus:
          record.ackStatus === 'delivered'
            ? 'confirmed'
            : record.ackStatus === 'pending'
              ? 'handoff_started'
              : 'pending',
        dedupeKey: `radar_${alertId}`,
        language,
      });
  },

  cancelActiveAlert: (): void => {
    const state = get();
    const current = state.activeAlert;
    if (!current) return;
    const cancelled: MeshEmergencyRecord = {
      ...current,
      ackStatus: 'cancelled',
    };
    const nextHistory = state.alertHistory.map((item) =>
      item.alertId === current.alertId ? cancelled : item,
    );
    saveStoredAlertHistory(nextHistory);
    set({
      activeAlert: cancelled,
      alertHistory: nextHistory,
    });
  },
}));
