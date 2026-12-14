import { beforeEach, describe, expect, it, vi } from 'vitest';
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
import { probeBrowserBluetoothStatus } from '@/services/radar/radar.service';
import { useRadarStore } from '@/stores/radar.store';

describe('Surakshak BLE Protocol, Integrity & Replay Protection', () => {
  beforeEach(() => {
    localStorage.clear();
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
});
