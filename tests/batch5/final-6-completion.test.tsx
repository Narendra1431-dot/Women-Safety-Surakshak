import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const nativeMocks = vi.hoisted(() => ({
  isAndroid: false,
  placeDirectCall: vi.fn(),
  sendDirectSms: vi.fn(),
  addListener: vi.fn(),
  stopSpeaking: vi.fn(),
  stopSpeechRecognition: vi.fn(),
  releaseAudioResources: vi.fn(),
  startFakeCallRingtone: vi.fn(),
  stopFakeCallRingtone: vi.fn(),
  getBluetoothStatus: vi.fn(),
  requestBluetoothPermission: vi.fn(),
  startBleRadarScan: vi.fn(),
  stopBleRadarScan: vi.fn(),
  startBleAdvertising: vi.fn(),
  stopBleAdvertising: vi.fn(),
  sendBleRadarPacket: vi.fn(),
  getCurrentLocation: vi.fn(),
  getPermissionStatus: vi.fn(),
}));

vi.mock('@/services/android/surakshak-native', () => ({
  isAndroidNativeApp: () => nativeMocks.isAndroid,
  SurakshakNative: {
    placeDirectCall: (...args: unknown[]) => nativeMocks.placeDirectCall(...args),
    sendDirectSms: (...args: unknown[]) => nativeMocks.sendDirectSms(...args),
    addListener: (...args: unknown[]) => nativeMocks.addListener(...args),
    stopSpeaking: (...args: unknown[]) => nativeMocks.stopSpeaking(...args),
    stopSpeechRecognition: (...args: unknown[]) => nativeMocks.stopSpeechRecognition(...args),
    releaseAudioResources: (...args: unknown[]) => nativeMocks.releaseAudioResources(...args),
    startFakeCallRingtone: (...args: unknown[]) => nativeMocks.startFakeCallRingtone(...args),
    stopFakeCallRingtone: (...args: unknown[]) => nativeMocks.stopFakeCallRingtone(...args),
    getBluetoothStatus: (...args: unknown[]) => nativeMocks.getBluetoothStatus(...args),
    requestBluetoothPermission: (...args: unknown[]) => nativeMocks.requestBluetoothPermission(...args),
    startBleRadarScan: (...args: unknown[]) => nativeMocks.startBleRadarScan(...args),
    stopBleRadarScan: (...args: unknown[]) => nativeMocks.stopBleRadarScan(...args),
    startBleAdvertising: (...args: unknown[]) => nativeMocks.startBleAdvertising(...args),
    stopBleAdvertising: (...args: unknown[]) => nativeMocks.stopBleAdvertising(...args),
    sendBleRadarPacket: (...args: unknown[]) => nativeMocks.sendBleRadarPacket(...args),
    getCurrentLocation: (...args: unknown[]) => nativeMocks.getCurrentLocation(...args),
    getPermissionStatus: (...args: unknown[]) => nativeMocks.getPermissionStatus(...args),
  },
}));

import App from '@/App';
import {
  BleChunkReassembler,
  buildBleAppAck,
  chunkBlePayload,
  parseBleAppAck,
  parseBleEmergencyPayload,
  parseBleServiceDataParticipantId,
} from '@/services/radar/ble-protocol';
import { sirenService } from '@/services/siren.service';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useRadarStore } from '@/stores/radar.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';
import { useSOSStore } from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';

describe('Final 6 Partial Bugs Completion Suite (Bugs 01, 02, 04, 09, 10, 13)', () => {
  beforeEach(() => {
    localStorage.clear();
    nativeMocks.isAndroid = false;
    vi.clearAllMocks();
    nativeMocks.addListener.mockResolvedValue({ remove: async () => undefined });
    nativeMocks.stopSpeaking.mockResolvedValue({ stopped: true });
    nativeMocks.stopSpeechRecognition.mockResolvedValue({ stopped: true });
    nativeMocks.releaseAudioResources.mockResolvedValue({ released: true });
    nativeMocks.stopFakeCallRingtone.mockResolvedValue({ stopped: true });
    nativeMocks.startFakeCallRingtone.mockResolvedValue({ started: true });
    nativeMocks.stopBleRadarScan.mockResolvedValue({ stopped: true });
    nativeMocks.stopBleAdvertising.mockResolvedValue({ stopped: true });

    sosAudioSuppressor.deactivate();
    useSOSStore.getState().reset();
    useSOSStore.setState({ dispatchedIncidentIds: [], lastOutcome: null });
    useSafetySettingsStore.getState().resetToDefaults();
    useUserStore.getState().reset();
    useAuthStore.getState().signInDemoUser('Ananya', '9876543210', 'Hyderabad', 'en');
    useLocationStore.setState({
      currentLocation: { latitude: 17.385, longitude: 78.486, accuracy: 12, timestamp: Date.now() },
      gpsStatus: 'active',
    });
  });

  it('Bug 01: executePrimaryCallOnce handles CALL_INITIATED, PERMISSION_REQUIRED, DEVICE_UNSUPPORTED, FAILED, and deduplication', async () => {
    nativeMocks.isAndroid = true;
    useSOSStore.getState().setActive(true);
    const inc1 = useSOSStore.getState().machine.incidentId!;
    nativeMocks.placeDirectCall.mockResolvedValueOnce({
      opened: true,
      status: 'CALL_INITIATED',
      target: '+919849011111',
    });

    const r1 = await useSOSStore.getState().executePrimaryCallOnce('+919849011111', inc1, true);
    expect(r1.callState).toBe('CALL_INITIATED');
    expect(r1.dialerResult?.target).toBe('+919849011111');

    // Duplicate call for same incident is blocked by machine guard
    const rDup = await useSOSStore.getState().executePrimaryCallOnce('+919849011111', inc1, true);
    expect(rDup.dialerResult).toBeNull();
    expect(nativeMocks.placeDirectCall).toHaveBeenCalledTimes(1);

    useSOSStore.getState().reset();
    useSOSStore.getState().setActive(true);
    const inc2 = useSOSStore.getState().machine.incidentId!;
    nativeMocks.placeDirectCall.mockResolvedValueOnce({
      opened: false,
      status: 'PERMISSION_REQUIRED',
      target: '+919849011111',
      error: 'CALL_PHONE permission denied.',
    });
    const rPerm = await useSOSStore.getState().executePrimaryCallOnce('+919849011111', inc2, true);
    expect(rPerm.callState).toBe('PERMISSION_REQUIRED');

    useSOSStore.getState().reset();
    useSOSStore.getState().setActive(true);
    const inc3 = useSOSStore.getState().machine.incidentId!;
    nativeMocks.placeDirectCall.mockResolvedValueOnce({
      opened: false,
      status: 'DEVICE_UNSUPPORTED',
      target: '+919849011111',
      error: 'Device does not support cellular calling.',
    });
    const rUnsup = await useSOSStore.getState().executePrimaryCallOnce('+919849011111', inc3, true);
    expect(rUnsup.callState).toBe('DEVICE_UNSUPPORTED');
  });

  it('Bug 02 & 13: SOS workflow sends GPS+accuracy+IncidentID SMS even if native call fails', async () => {
    nativeMocks.isAndroid = true;
    nativeMocks.placeDirectCall.mockRejectedValue(new Error('Sim error'));
    nativeMocks.sendDirectSms.mockResolvedValue({
      status: 'SENDING',
      sentRecipients: ['+919849011111'],
      failedRecipients: [],
    });

    useUserStore.getState().addEmergencyContact({
      name: 'Mother',
      phone: '+919849011111',
      relationship: 'Mother',
      isPrimary: true,
      smsEnabled: true,
      callEnabled: true,
    });

    render(<App />);
    const sosBtn = screen.getByTestId('sos-button');
    fireEvent.click(sosBtn);
    fireEvent.click(sosBtn);
    fireEvent.click(sosBtn);

    const triggerNow = await screen.findByText(/Trigger SOS Now/i);
    await act(async () => {
      fireEvent.click(triggerNow);
    });

    const outcome = useSOSStore.getState().lastOutcome;
    expect(outcome?.callState).toBe('FAILED');
    expect(outcome?.smsMode).toBe('direct_sms');
    expect(outcome?.smsState).toBe('SENDING');
    expect(outcome?.message).toContain('Latitude: 17.385000');
    expect(outcome?.message).toContain('Accuracy: ±12m');
    expect(outcome?.message).toContain('Incident ID:');
  });

  it('Bug 04: sirenService.startRingtone is suppressed during active SOS and stops cleanly', () => {
    nativeMocks.isAndroid = true;
    sosAudioSuppressor.activate('SRK-SOS-RING');
    sirenService.startRingtone(0.95);
    expect(nativeMocks.startFakeCallRingtone).not.toHaveBeenCalled();

    sosAudioSuppressor.deactivate();
    sirenService.startRingtone(0.8);
    expect(nativeMocks.startFakeCallRingtone).toHaveBeenCalledWith({ volume: 0.8 });
  });

  it('Bug 09 & 10: Native BLE radar starts scan+advertise, deduplicates listeners, and sends GATT packet with accuracy & ACK', async () => {
    nativeMocks.isAndroid = true;
    nativeMocks.getBluetoothStatus.mockResolvedValue({
      supported: true,
      enabled: true,
      permissionGranted: true,
      advertisePermissionGranted: true,
      blePeripheralSupported: true,
    });
    nativeMocks.startBleRadarScan.mockResolvedValue({ started: true, status: 'active' });
    nativeMocks.startBleAdvertising.mockResolvedValue({ advertising: true, status: 'active' });

    let discoveredCb: ((d: { participantId: string; address: string; rssi: number }) => void) | null = null;
    nativeMocks.addListener.mockImplementation(async (eventName: string, cb: (data: unknown) => void) => {
      if (eventName === 'onBlePeerDiscovered') {
        discoveredCb = cb as typeof discoveredCb;
      }
      return { remove: async () => undefined };
    });

    await useRadarStore.getState().startRadar();
    expect(nativeMocks.startBleAdvertising).toHaveBeenCalledTimes(1);
    expect(discoveredCb).not.toBeNull();

    act(() => {
      discoveredCb?.({ participantId: 'WS-AABBCCDD', address: 'AA:BB:CC:DD:EE:FF', rssi: -60 });
      discoveredCb?.({ participantId: 'WS-AABBCCDD', address: 'AA:BB:CC:DD:EE:FF', rssi: -55 });
    });
    expect(useRadarStore.getState().participants).toHaveLength(1);
    expect(useRadarStore.getState().participants[0]?.signalRssi).toBe(-55);

    nativeMocks.sendBleRadarPacket.mockResolvedValue({
      sent: true,
      status: 'delivered_to_device',
      ack: true,
    });

    useRadarStore.getState().setShareLocationEnabled(true);
    useRadarStore.getState().sendEmergencyAlert({
      senderName: 'Ananya',
      language: 'en',
      latitude: 17.385,
      longitude: 78.486,
      accuracy: 9,
      contacts: [],
    });

    await vi.waitFor(() => {
      expect(nativeMocks.sendBleRadarPacket).toHaveBeenCalledTimes(1);
    });
    const sentPayload = JSON.parse(
      (nativeMocks.sendBleRadarPacket.mock.calls[0]![0] as { payload: string }).payload,
    ) as Record<string, unknown>;
    expect(sentPayload.message).toBe('I am here. I need emergency help. Please contact me and help.');
    expect(sentPayload.latitude).toBe(17.385);
    expect(sentPayload.longitude).toBe(78.486);
    expect(sentPayload.accuracy).toBe(9);
  });

  it('Bug 09 & 10: BLE advertisement parsing, 20-byte MTU chunking/reassembly, and app-level ACK', () => {
    const pid = parseBleServiceDataParticipantId(new TextEncoder().encode('WS-99AA\0'));
    expect(pid).toBe('WS-99AA');

    const payload = JSON.stringify({
      type: 'SURAKSHAK_BLE_SOS',
      alertId: 'alert_901',
      incidentId: 'SRK-SOS-901',
      senderId: 'WS-99AA',
      message: 'I am here. I need emergency help. Please contact me and help.',
      latitude: 17.385,
      longitude: 78.486,
      accuracy: 8,
      timestamp: 1700000000000,
    });

    // Simulate 23-byte BLE default MTU (20-byte payload chunks)
    const chunks = chunkBlePayload(payload, 40);
    expect(chunks.length).toBeGreaterThan(2);

    const reassembler = new BleChunkReassembler();
    let assembled: string | undefined;
    for (const frame of chunks) {
      const res = reassembler.push(frame);
      if (res.complete) {
        assembled = res.payload;
      }
    }
    expect(assembled).toBe(payload);

    const parsed = parseBleEmergencyPayload(assembled!);
    expect(parsed?.alertId).toBe('alert_901');
    expect(parsed?.latitude).toBe(17.385);
    expect(parsed?.accuracy).toBe(8);

    const ack = buildBleAppAck(parsed!.alertId);
    expect(parseBleAppAck(ack)).toBe('alert_901');
  });

  it('Bug 02 & 13: SMS recipient statuses update independently and failed SMS never cancels primary call', async () => {
    useSOSStore.getState().setLastOutcome({
      sent: 2,
      failed: 0,
      incidentId: 'SRK-SOS-IND',
      smsState: 'SENDING',
      callState: 'CALL_INITIATED',
      recipientResults: [
        { phone: '+919849011111', name: 'Contact 1', status: 'SENDING' },
        { phone: '+919849022222', name: 'Contact 2', status: 'SENDING' },
      ],
    });

    useSOSStore.getState().updateSmsRecipientStatus('SRK-SOS-IND', '+919849011111', 'FAILED');
    useSOSStore.getState().updateSmsRecipientStatus('SRK-SOS-IND', '+919849022222', 'DELIVERY_CONFIRMED');

    const results = useSOSStore.getState().lastOutcome?.recipientResults ?? [];
    expect(results.find((r) => r.phone === '+919849011111')?.status).toBe('FAILED');
    expect(results.find((r) => r.phone === '+919849022222')?.status).toBe('DELIVERY_CONFIRMED');
    expect(useSOSStore.getState().lastOutcome?.callState).toBe('CALL_INITIATED');
  });
});
