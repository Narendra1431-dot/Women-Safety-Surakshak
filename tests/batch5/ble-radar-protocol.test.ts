import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RadarDisplay } from '@/components/radar/RadarDisplay';

const { mockState, mockListeners, sendBleRadarPacketMock } = vi.hoisted(() => ({
  mockState: { isAndroid: false },
  mockListeners: new Map<string, (data: unknown) => void>(),
  sendBleRadarPacketMock: vi
    .fn()
    .mockResolvedValueOnce({
      sent: true,
      status: 'received',
      ack: false,
      receivedByPeerApp: false,
      chunks: 2,
      mtu: 185,
    })
    .mockResolvedValueOnce({
      sent: true,
      status: 'acknowledged',
      ack: true,
      receivedByPeerApp: true,
      chunks: 2,
      mtu: 185,
    }),
}));

vi.mock('@/services/android/surakshak-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/android/surakshak-native')>();
  return {
    ...actual,
    isAndroidNativeApp: () => mockState.isAndroid,
    SurakshakNative: {
      getBluetoothStatus: vi.fn().mockResolvedValue({
        supported: true,
        enabled: true,
        permissionGranted: true,
        advertisePermissionGranted: true,
        scannerAvailable: true,
        blePeripheralSupported: false,
        multipleAdvSupported: false,
      }),
      addListener: vi.fn((eventName: string, fn: (data: unknown) => void) => {
        mockListeners.set(eventName, fn);
        return Promise.resolve({ remove: async () => undefined });
      }),
      startBleRadarScan: vi.fn().mockResolvedValue({ started: true, status: 'active' }),
      stopBleRadarScan: vi.fn().mockResolvedValue({ stopped: true }),
      startBleAdvertising: vi.fn().mockResolvedValue({
        advertising: false,
        status: 'unsupported',
        error: 'ble_peripheral_unsupported',
      }),
      stopBleAdvertising: vi.fn().mockResolvedValue({ stopped: true }),
      sendBleRadarPacket: sendBleRadarPacketMock,
    },
  };
});

import {
  BleChunkReassembler,
  BleReplayGuard,
  buildBleAppAck,
  chunkBlePayload,
  MAX_BLE_REPLAY_AGE_MS,
  parseBleAppAck,
  parseBleEmergencyPayload,
  parseBleServiceDataParticipantId,
  signBleEmergencyPayload,
  verifyBleEmergencyPayload,
} from '@/services/radar/ble-protocol';
import {
  canSendConsentedMessage,
  createNormalBluetoothDevice,
  createVerifiedParticipant,
} from '@/services/radar/mesh.service';
import { probeBrowserBluetoothStatus } from '@/services/radar/radar.service';
import { useRadarStore } from '@/stores/radar.store';

describe('Surakshak BLE Protocol, Integrity & Replay Protection', () => {
  beforeEach(() => {
    localStorage.clear();
    mockState.isAndroid = false;
    mockListeners.clear();
    useRadarStore.getState().stopRadar();
    vi.restoreAllMocks();
  });

  it('signs emergency payload and rejects tampered payloads', () => {
    const now = Date.now();
    const signed = signBleEmergencyPayload({
      type: 'SURAKSHAK_BLE_SOS',
      alertId: 'alert_sec_1',
      incidentId: 'SRK-BLE-1',
      senderId: 'WS-ABCD1234',
      message: 'I am here. I need emergency help. Please contact me and help.',
      latitude: 17.385,
      longitude: 78.486,
      accuracy: 8,
      timestamp: now,
    });

    expect(signed.sig).toBeTruthy();
    expect(signed.nonce).toBeTruthy();
    expect(verifyBleEmergencyPayload(signed, now).valid).toBe(true);

    const tampered = { ...signed, latitude: 18.0 };
    const tamperedRes = verifyBleEmergencyPayload(tampered, now);
    expect(tamperedRes.valid).toBe(false);
    expect(tamperedRes.reason).toBe('integrity_mismatch');
  });

  it('prevents replay attacks via timestamp window and duplicate alertId guard', () => {
    const now = Date.now();
    const guard = new BleReplayGuard();

    expect(guard.accept('alert_1', now, now)).toBe(true);
    expect(guard.accept('alert_1', now, now + 1000)).toBe(false);
    expect(guard.accept('alert_old', now - MAX_BLE_REPLAY_AGE_MS - 1000, now)).toBe(false);
  });

  it('chunks and reassembles signed payload across 20-byte MTU frames', () => {
    const signed = signBleEmergencyPayload({
      type: 'SURAKSHAK_BLE_SOS',
      alertId: 'alert_mtu_1',
      incidentId: 'SRK-MTU-1',
      senderId: 'WS-PEER99',
      message: 'I am here. I need emergency help. Please contact me and help.',
      latitude: 17.385,
      longitude: 78.486,
      accuracy: 12,
      timestamp: Date.now(),
    });
    const raw = JSON.stringify(signed);
    const frames = chunkBlePayload(raw, 20);
    expect(frames.length).toBeGreaterThan(5);

    const reassembler = new BleChunkReassembler();
    let assembled: string | undefined;
    for (const f of frames) {
      const res = reassembler.push(f);
      if (res.complete) assembled = res.payload;
    }
    expect(assembled).toBe(raw);
    const parsed = parseBleEmergencyPayload(assembled!);
    expect(parsed?.sig).toBe(signed.sig);
    expect(verifyBleEmergencyPayload(parsed!).valid).toBe(true);
  });

  it('parses advertising service data and app-level ACK frames', () => {
    expect(parseBleServiceDataParticipantId(new TextEncoder().encode('WS-1122\0'))).toBe('WS-1122');
    expect(parseBleServiceDataParticipantId(new Uint8Array([]))).toBeNull();

    const ack = buildBleAppAck('alert_ack_9');
    expect(ack).toBe('ACK|alert_ack_9');
    expect(parseBleAppAck(ack)).toBe('alert_ack_9');
    expect(parseBleAppAck('INVALID')).toBeNull();
  });

  it('reports unsupported/disabled Bluetooth honestly without faking peers', async () => {
    vi.stubGlobal('navigator', { ...navigator, bluetooth: undefined });
    const status = await probeBrowserBluetoothStatus();
    expect(status).toBe('unsupported');
    expect(useRadarStore.getState().participants).toEqual([]);
  });

  it('tracks DISCOVERED -> SENDING -> RECEIVED vs ACKNOWLEDGED -> FAILED honestly on Android BLE', async () => {
    mockState.isAndroid = true;

    await useRadarStore.getState().startRadar();
    expect(useRadarStore.getState().scanState).toBe('scanning');
    expect(useRadarStore.getState().blePeripheralSupported).toBe(false);

    // Simulate real peer discovered via scan callback
    mockListeners.get('onBlePeerDiscovered')?.({
      participantId: 'WS-REALPEER',
      address: 'AA:BB:CC:DD:EE:FF',
      rssi: -64,
    });
    expect(useRadarStore.getState().peerDeliveryStates['WS-REALPEER']).toBe('discovered');

    // Case 1: GATT write succeeded, no ACK notification -> 'received' (NOT acknowledged)
    await useRadarStore.getState().sendDirectPeerAlert({
      participantId: 'WS-REALPEER',
      language: 'en',
      latitude: 17.385,
      longitude: 78.486,
      accuracy: 10,
    });
    expect(sendBleRadarPacketMock).toHaveBeenCalledTimes(1);
    expect(useRadarStore.getState().peerDeliveryStates['WS-REALPEER']).toBe('received');

    // Case 2: App-level ACK notification received -> 'acknowledged'
    await useRadarStore.getState().sendDirectPeerAlert({
      participantId: 'WS-REALPEER',
      language: 'en',
      latitude: 17.385,
      longitude: 78.486,
      accuracy: 10,
    });
    expect(useRadarStore.getState().peerDeliveryStates['WS-REALPEER']).toBe('acknowledged');

    // Case 3: Bluetooth turned off mid-session -> honest disabled state
    mockListeners.get('onBluetoothStateChanged')?.({ supported: true, enabled: false });
    expect(useRadarStore.getState().bluetoothStatus).toBe('disabled');
    expect(useRadarStore.getState().scanState).toBe('idle');
  });

  it('classifies Normal Bluetooth (grey) vs Surakshak User (green/blue) and enforces consent-based messaging', async () => {
    const normalBt = createNormalBluetoothDevice({ deviceId: 'BT-A1B2C3', signalRssi: -72 });
    const surakshakPeer = createVerifiedParticipant({
      participantId: 'WS-USER11',
      signalRssi: -60,
      transport: 'ble',
      connectionStatus: 'awaiting_consent',
    });
    const connectedPeer = createVerifiedParticipant({
      participantId: 'WS-USER22',
      signalRssi: -55,
      transport: 'ble',
      connectionStatus: 'connected',
    });

    expect(canSendConsentedMessage(normalBt)).toBe(false);
    expect(canSendConsentedMessage(surakshakPeer)).toBe(false);
    expect(canSendConsentedMessage(connectedPeer)).toBe(true);

    useRadarStore.setState({ participants: [normalBt, surakshakPeer, connectedPeer] });

    // Requesting connection on normal_bluetooth must do nothing
    useRadarStore.getState().requestPeerConnection('BT-A1B2C3');
    expect(
      useRadarStore.getState().participants.find((p) => p.participantId === 'BT-A1B2C3')?.connectionStatus,
    ).toBe('discovered');

    // Sending direct alert to normal_bluetooth must be blocked
    await useRadarStore.getState().sendDirectPeerAlert({
      participantId: 'BT-A1B2C3',
      language: 'en',
      latitude: 17.385,
      longitude: 78.486,
    });
    expect(useRadarStore.getState().bleDeliveryNote).toMatch(/Cannot send Surakshak alert/i);

    // Consented message to unapproved Surakshak user must be rejected
    const unapprovedRes = await useRadarStore.getState().sendConsentedPeerMessage({
      participantId: 'WS-USER11',
      text: 'Hello',
    });
    expect(unapprovedRes).toEqual({ sent: false, reason: 'consent_required' });

    // Visual distinction on RadarDisplay: grey for normal_bluetooth, blue/green for Surakshak users
    render(
      React.createElement(RadarDisplay, {
        scanState: 'scanning',
        participants: [normalBt, surakshakPeer, connectedPeer],
      }),
    );
    const greyBlip = screen.getByTestId('radar-blip-BT-A1B2C3');
    const blueBlip = screen.getByTestId('radar-blip-WS-USER11');
    const greenBlip = screen.getByTestId('radar-blip-WS-USER22');
    expect(greyBlip.className).toContain('bg-slate-500');
    expect(blueBlip.className).toContain('bg-blue-600');
    expect(greenBlip.className).toContain('bg-forest-green');
  });
});
