import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import App from '@/App';
import {
  MAX_MESH_HOPS,
  MAX_PACKETS_PER_SENDER_PER_MINUTE,
  MeshRoutingGuard,
  classifySignalStrength,
  createVerifiedParticipant,
  decryptMeshPayload,
  derivePeerSharedAesKey,
  encryptMeshPayload,
  estimateApproximateMeters,
  generateAnonymousParticipantId,
  generateMeshSessionKeyPair,
  signMeshFrame,
  verifyMeshFrameSignature,
} from '@/services/radar/mesh.service';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useLocationStore } from '@/stores/location.store';
import { useRadarStore } from '@/stores/radar.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useUserStore } from '@/stores/user.store';
import type { MeshPacketEnvelope } from '@/types/radar.types';

function makePacket(overrides: Partial<MeshPacketEnvelope> = {}): MeshPacketEnvelope {
  return {
    packetId: 'pkt-1',
    senderId: 'WS-AAAABBBB',
    nonce: 'nonce-1',
    hopCount: 0,
    maxHops: MAX_MESH_HOPS,
    expiresAt: Date.now() + 60_000,
    ciphertext: 'cipher',
    iv: 'iv',
    signature: 'sig',
    ...overrides,
  };
}

describe('Hybrid Mesh Emergency Radar', () => {
  beforeEach(() => {
    useDisguiseStore.getState().setEnabled(false);
    useDisguiseStore.getState().lock();
    useLocationStore.getState().reset();
    useRadarStore.setState({
      participants: [],
      scanState: 'idle',
      bluetoothStatus: 'unsupported',
      wifiAwareStatus: 'unsupported',
      activeAlert: null,
      alertHistory: [],
      shareLocationEnabled: false,
      relayEnabled: true,
      customMessage: 'I AM HERE. I NEED EMERGENCY HELP. PLEASE CONTACT ME OR HELP ME.',
    });
  });

  it('preserves 5 bottom tabs, renders fixed top-right Safety Radar button on Map, and opens WOMEN SAFETY RADAR', async () => {
    render(<App />);

    const nav = screen.getByRole('navigation', { name: 'Primary Navigation' });
    const navButtons = nav.querySelectorAll('button');
    expect(navButtons).toHaveLength(5);

    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    const radarButton = screen.getByRole('button', { name: 'Safety Radar' });
    expect(radarButton).toBeInTheDocument();

    fireEvent.click(radarButton);
    await waitFor(() => {
      expect(screen.getByText('WOMEN SAFETY RADAR')).toBeInTheDocument();
    });
    expect(screen.queryByRole('navigation', { name: 'Primary Navigation' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Safety Radar' })).toBeInTheDocument();
    });
    expect(screen.getByRole('navigation', { name: 'Primary Navigation' })).toBeInTheDocument();
  });

  it('displays zero fabricated nearby users by default and truthfully shows Not Supported / Bluetooth OFF states', async () => {
    const getAvailabilityMock = vi.fn().mockResolvedValue(false);
    Object.defineProperty(navigator, 'bluetooth', {
      configurable: true,
      value: { getAvailability: getAvailabilityMock },
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    fireEvent.click(screen.getByRole('button', { name: 'Safety Radar' }));

    await waitFor(() => {
      expect(screen.getByTestId('radar-nearby-count')).toHaveTextContent('0');
      expect(screen.getByText('Bluetooth OFF')).toBeInTheDocument();
    });
    expect(screen.getByText('Not Supported')).toBeInTheDocument();
    expect(screen.getByText('No nearby Women Safety users detected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /VIEW NEARBY USERS/i }));
    expect(
      screen.getByText(/Radar never shows simulated or non-participating Bluetooth devices/i),
    ).toBeInTheDocument();

    delete (navigator as { bluetooth?: unknown }).bluetooth;
  });

  it('reports honest No Peer ACK, Pending (offline mesh peers), Delivered (peer ACK / online contacts), and Cancelled', async () => {
    const onLineSpy = vi.spyOn(window.navigator, 'onLine', 'get');
    onLineSpy.mockReturnValue(false);

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    fireEvent.click(screen.getByRole('button', { name: 'Safety Radar' }));

    // 1. Offline + 0 peers => No Peer ACK
    fireEvent.click(screen.getByRole('button', { name: 'SEND EMERGENCY ALERT' }));
    await waitFor(() => {
      expect(screen.getByTestId('radar-alert-status')).toHaveTextContent('No Peer ACK');
    });

    // 2. Offline + 1 discovered peer => Pending, then real peer ACK => Delivered
    act(() => {
      useRadarStore.setState({
        participants: [
          createVerifiedParticipant({
            participantId: 'WS-11223344',
            signalRssi: -64,
            transport: 'ble',
            connectionStatus: 'connected',
            hopCount: 1,
          }),
        ],
      });
    });
    fireEvent.click(screen.getByRole('button', { name: 'SEND EMERGENCY ALERT' }));
    await waitFor(() => {
      expect(screen.getByTestId('radar-alert-status')).toHaveTextContent('Pending');
    });
    const pendingId = useRadarStore.getState().activeAlert?.alertId;
    expect(pendingId).toBeDefined();
    act(() => {
      useRadarStore.getState().receivePeerAck(pendingId!);
    });
    await waitFor(() => {
      expect(screen.getByTestId('radar-alert-status')).toHaveTextContent(
        'Delivered — recipient acknowledged',
      );
    });

    // 3. Switch online with contacts => Delivered & SMS history updated
    act(() => {
      useUserStore.getState().addEmergencyContact({
        name: 'Test Guardian',
        phone: '+919811111111',
        relationship: 'Guardian',
      });
    });
    onLineSpy.mockReturnValue(true);
    const beforeSms = useSafetyStore.getState().smsHistory.length;
    fireEvent.click(screen.getByRole('button', { name: 'SEND EMERGENCY ALERT' }));
    await waitFor(() => {
      expect(screen.getByTestId('radar-alert-status')).toHaveTextContent(
        'Delivered — recipient acknowledged',
      );
    });
    expect(useSafetyStore.getState().smsHistory.length).toBeGreaterThan(beforeSms);

    // 4. Cancel Alert
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL ALERT' }));
    expect(screen.getByTestId('radar-alert-status')).toHaveTextContent('Emergency alert cancelled');

    onLineSpy.mockRestore();
  });

  it('omits GPS coordinates unless Share My Location is enabled and attaches live GPS when consented', async () => {
    useLocationStore.getState().setCurrentLocation(
      { latitude: 17.385, longitude: 78.4867, accuracy: 8, timestamp: Date.now() },
      'live_gps',
    );
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    fireEvent.click(screen.getByRole('button', { name: 'Safety Radar' }));

    await waitFor(() => {
      expect(screen.getByTestId('radar-gps-status')).toHaveTextContent('Live GPS: 17.3850, 78.4867 (±8 m)');
    });

    // Without consent
    fireEvent.click(screen.getByRole('button', { name: 'SEND EMERGENCY ALERT' }));
    expect(useRadarStore.getState().activeAlert?.sharedLocation).toBe(false);
    expect(useRadarStore.getState().activeAlert?.latitude).toBeNull();

    // With consent enabled
    fireEvent.click(screen.getByLabelText('SHARE MY LOCATION'));
    fireEvent.click(screen.getByRole('button', { name: 'SEND EMERGENCY ALERT' }));
    expect(useRadarStore.getState().activeAlert?.sharedLocation).toBe(true);
    expect(useRadarStore.getState().activeAlert?.latitude).toBe(17.385);
    expect(useRadarStore.getState().activeAlert?.longitude).toBe(78.4867);
  });

  it('enforces replay guard, hop bound, multi-hop ACK deduplication, store-and-forward pruning, and rate limit', () => {
    const guard = new MeshRoutingGuard();
    const now = Date.now();
    const valid = makePacket({ nonce: 'nonce-a' });
    expect(guard.validateInboundPacket(valid, now)).toBe(true);
    expect(guard.validateInboundPacket(valid, now)).toBe(false);
    expect(guard.validateInboundPacket(makePacket({ nonce: 'expired', expiresAt: now - 5 }), now)).toBe(
      false,
    );

    expect(guard.shouldRelayPacket(makePacket({ hopCount: MAX_MESH_HOPS }), true)).toBe(false);
    expect(guard.shouldRelayPacket(makePacket({ hopCount: 1 }), false)).toBe(false);
    expect(guard.shouldRelayPacket(makePacket({ hopCount: 1 }), true)).toBe(true);

    expect(guard.shouldRelayAck('ack-nonce-1', 1, true)).toBe(true);
    expect(guard.shouldRelayAck('ack-nonce-1', 1, true)).toBe(false);
    expect(guard.shouldRelayAck('ack-nonce-2', MAX_MESH_HOPS, true)).toBe(false);
    expect(guard.shouldRelayAck('ack-nonce-3', 1, false)).toBe(false);

    for (let i = 0; i < MAX_PACKETS_PER_SENDER_PER_MINUTE; i += 1) {
      expect(
        guard.validateInboundPacket(
          makePacket({ senderId: 'WS-RATELIMIT', nonce: `rate-${i}` }),
          now,
        ),
      ).toBe(true);
    }
    expect(
      guard.validateInboundPacket(
        makePacket({ senderId: 'WS-RATELIMIT', nonce: 'rate-overflow' }),
        now,
      ),
    ).toBe(false);

    guard.enqueueStoreAndForward(makePacket({ packetId: 'queued-valid', expiresAt: now + 5000 }), now);
    guard.enqueueStoreAndForward(makePacket({ packetId: 'queued-stale', expiresAt: now - 10 }), now);
    expect(guard.drainStoreAndForward(now).map((p) => p.packetId)).toEqual(['queued-valid']);
  });

  it('encrypts/decrypts payloads via ECDH P-256 + AES-256-GCM and verifies HMAC-SHA256 frame signatures', async () => {
    const id = generateAnonymousParticipantId();
    expect(id).toMatch(/^WS-[0-9A-F]{8}$/);
    expect(classifySignalStrength(-58)).toBe('strong');
    expect(classifySignalStrength(-74)).toBe('medium');
    expect(classifySignalStrength(-92)).toBe('weak');
    expect(estimateApproximateMeters(-59)).toBe(1);
    expect(estimateApproximateMeters(5)).toBeNull();

    const alice = await generateMeshSessionKeyPair();
    const bob = await generateMeshSessionKeyPair();
    if (alice && bob) {
      const aliceAes = await derivePeerSharedAesKey(alice.privateKey, bob.publicKey);
      const bobAes = await derivePeerSharedAesKey(bob.privateKey, alice.publicKey);
      const { ciphertext, iv } = await encryptMeshPayload(
        aliceAes,
        'I AM HERE. I NEED EMERGENCY HELP.',
      );
      const plaintext = await decryptMeshPayload(bobAes, ciphertext, iv);
      expect(plaintext).toBe('I AM HERE. I NEED EMERGENCY HELP.');

      const secret = new Uint8Array(new ArrayBuffer(32));
      crypto.getRandomValues(secret);
      const sig = await signMeshFrame(secret, `${id}|${iv}|${ciphertext}`);
      expect(await verifyMeshFrameSignature(secret, `${id}|${iv}|${ciphertext}`, sig)).toBe(true);
      expect(await verifyMeshFrameSignature(secret, `${id}|tampered|${ciphertext}`, sig)).toBe(false);
    }
  });
});
