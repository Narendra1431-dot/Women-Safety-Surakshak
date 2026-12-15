import type { MeshPacketEnvelope, MeshTransportKind, PeerConnectionStatus, RadarParticipant } from '@/types/radar.types';

export const WOMEN_SAFETY_BLE_SERVICE_UUID = '6b8e5f10-4d3a-4e12-9f50-574f4d454e53';
export const MAX_MESH_HOPS = 4;
export const MAX_PACKETS_PER_SENDER_PER_MINUTE = 12;
export const PACKET_TTL_MS = 5 * 60 * 1000;
const SEEN_CACHE_LIMIT = 500;
const STORE_FORWARD_LIMIT = 64;

export function generateAnonymousParticipantId(): string {
  const bytes = new Uint8Array(4);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `WS-${hex}`;
}

export function estimateApproximateMeters(rssi: number): number | null {
  if (!Number.isFinite(rssi) || rssi > 0 || rssi < -110) {
    return null;
  }
  const txPowerAtOneMeter = -59;
  const pathLossExponent = 2.4;
  const distance = Math.pow(10, (txPowerAtOneMeter - rssi) / (10 * pathLossExponent));
  return Math.max(1, Math.min(250, Math.round(distance)));
}

export function classifySignalStrength(rssi: number): 'strong' | 'medium' | 'weak' {
  if (rssi >= -62) return 'strong';
  if (rssi >= -78) return 'medium';
  return 'weak';
}

export function deriveParticipantBearing(participantId: string): number {
  let hash = 0;
  for (let i = 0; i < participantId.length; i += 1) {
    hash = (hash * 31 + participantId.charCodeAt(i)) % 360;
  }
  return hash;
}

export function createVerifiedParticipant(params: {
  participantId: string;
  signalRssi: number;
  transport: MeshTransportKind;
  connectionStatus?: PeerConnectionStatus;
  hopCount?: number;
}): RadarParticipant {
  return {
    participantId: params.participantId,
    deviceCategory: 'surakshak_user',
    signalRssi: params.signalRssi,
    signalStrengthLabel: classifySignalStrength(params.signalRssi),
    approxMeters: estimateApproximateMeters(params.signalRssi),
    transport: params.transport,
    connectionStatus: params.connectionStatus ?? 'discovered',
    consentApproved: params.connectionStatus === 'connected',
    hopCount: params.hopCount ?? 1,
    bearingDegrees: deriveParticipantBearing(params.participantId),
    lastSeenAt: Date.now(),
  };
}

export function createNormalBluetoothDevice(params: {
  deviceId: string;
  signalRssi: number;
}): RadarParticipant {
  return {
    participantId: params.deviceId,
    deviceCategory: 'normal_bluetooth',
    signalRssi: params.signalRssi,
    signalStrengthLabel: classifySignalStrength(params.signalRssi),
    approxMeters: estimateApproximateMeters(params.signalRssi),
    transport: 'ble',
    connectionStatus: 'discovered',
    consentApproved: false,
    hopCount: 1,
    bearingDegrees: deriveParticipantBearing(params.deviceId),
    lastSeenAt: Date.now(),
  };
}

export function canSendConsentedMessage(participant: RadarParticipant | undefined): boolean {
  if (!participant) return false;
  if (participant.deviceCategory === 'normal_bluetooth') return false;
  return participant.consentApproved && participant.connectionStatus === 'connected';
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generates an ephemeral ECDH P-256 identity keypair and derives an AES-256-GCM
 * shared secret with a verified peer's public key using Web Crypto.
 */
export async function generateMeshSessionKeyPair(): Promise<CryptoKeyPair | null> {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    return null;
  }
  return globalThis.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey'],
  );
}

export async function derivePeerSharedAesKey(
  localPrivateKey: CryptoKey,
  peerPublicKey: CryptoKey,
): Promise<CryptoKey> {
  return globalThis.crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPublicKey },
    localPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptMeshPayload(
  aesKey: CryptoKey,
  plaintext: string,
): Promise<{ ciphertext: string; iv: string }> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const encrypted = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded,
  );
  return {
    ciphertext: toBase64(new Uint8Array(encrypted)),
    iv: toBase64(iv),
  };
}

export async function decryptMeshPayload(
  aesKey: CryptoKey,
  ciphertext: string,
  iv: string,
): Promise<string> {
  const decrypted = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(iv) },
    aesKey,
    fromBase64(ciphertext),
  );
  return new TextDecoder().decode(decrypted);
}

export async function signMeshFrame(
  secretBytes: Uint8Array<ArrayBuffer>,
  frameContent: string,
): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(frameContent),
  );
  return toBase64(new Uint8Array(sig));
}

export async function verifyMeshFrameSignature(
  secretBytes: Uint8Array<ArrayBuffer>,
  frameContent: string,
  signatureB64: string,
): Promise<boolean> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  return globalThis.crypto.subtle.verify(
    'HMAC',
    key,
    fromBase64(signatureB64),
    new TextEncoder().encode(frameContent),
  );
}

/**
 * Pure mesh routing guard enforcing replay suppression, TTL expiry,
 * bounded hop count (max 4), multi-hop ACK propagation, per-sender flooding protection,
 * and bounded store-and-forward buffering.
 */
export class MeshRoutingGuard {
  private readonly seenNonces: string[] = [];
  private readonly seenAckNonces: string[] = [];
  private readonly senderWindowMap = new Map<string, number[]>();
  private readonly queue: MeshPacketEnvelope[] = [];

  public validateInboundPacket(packet: MeshPacketEnvelope, now = Date.now()): boolean {
    if (packet.expiresAt <= now) {
      return false;
    }
    if (packet.hopCount < 0 || packet.hopCount > MAX_MESH_HOPS || packet.maxHops > MAX_MESH_HOPS) {
      return false;
    }
    if (this.seenNonces.includes(packet.nonce)) {
      return false;
    }

    const oneMinuteAgo = now - 60_000;
    const recent = (this.senderWindowMap.get(packet.senderId) ?? []).filter(
      (timestamp) => timestamp > oneMinuteAgo,
    );
    if (recent.length >= MAX_PACKETS_PER_SENDER_PER_MINUTE) {
      this.senderWindowMap.set(packet.senderId, recent);
      return false;
    }

    recent.push(now);
    this.senderWindowMap.set(packet.senderId, recent);
    this.seenNonces.push(packet.nonce);
    if (this.seenNonces.length > SEEN_CACHE_LIMIT) {
      this.seenNonces.shift();
    }
    return true;
  }

  public shouldRelayPacket(packet: MeshPacketEnvelope, relayEnabled: boolean): boolean {
    if (!relayEnabled) return false;
    return packet.hopCount + 1 <= Math.min(packet.maxHops, MAX_MESH_HOPS);
  }

  public shouldRelayAck(
    ackNonce: string,
    hopCount: number,
    relayEnabled: boolean,
  ): boolean {
    if (!relayEnabled) return false;
    if (hopCount < 0 || hopCount + 1 > MAX_MESH_HOPS) return false;
    if (this.seenAckNonces.includes(ackNonce)) return false;
    this.seenAckNonces.push(ackNonce);
    if (this.seenAckNonces.length > SEEN_CACHE_LIMIT) {
      this.seenAckNonces.shift();
    }
    return true;
  }

  public enqueueStoreAndForward(packet: MeshPacketEnvelope, now = Date.now()): void {
    this.pruneExpired(now);
    if (this.queue.some((item) => item.packetId === packet.packetId)) {
      return;
    }
    if (this.queue.length >= STORE_FORWARD_LIMIT) {
      this.queue.shift();
    }
    this.queue.push(packet);
  }

  public drainStoreAndForward(now = Date.now()): MeshPacketEnvelope[] {
    this.pruneExpired(now);
    return this.queue.splice(0, this.queue.length);
  }

  public queueLength(now = Date.now()): number {
    this.pruneExpired(now);
    return this.queue.length;
  }

  private pruneExpired(now: number): void {
    for (let i = this.queue.length - 1; i >= 0; i -= 1) {
      if (this.queue[i].expiresAt <= now) {
        this.queue.splice(i, 1);
      }
    }
  }
}
