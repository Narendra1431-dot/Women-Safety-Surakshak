export interface BleEmergencyPayload {
  type: 'SURAKSHAK_BLE_SOS';
  alertId: string;
  incidentId?: string | null;
  senderId: string;
  message: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  timestamp: number;
  nonce?: string;
  sig?: string;
}

export const MAX_BLE_REPLAY_AGE_MS = 5 * 60_000;

export function computeBleIntegrityTag(payload: Omit<BleEmergencyPayload, 'sig'>): string {
  const canonical = [
    payload.type,
    payload.alertId,
    payload.incidentId ?? '',
    payload.senderId,
    payload.message,
    payload.latitude ?? '',
    payload.longitude ?? '',
    payload.accuracy ?? '',
    payload.timestamp,
    payload.nonce ?? '',
  ].join('|');
  // FNV-1a 64-bit style dual 32-bit digest for synchronous, offline-safe integrity verification
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i += 1) {
    const c = canonical.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function signBleEmergencyPayload(
  payload: Omit<BleEmergencyPayload, 'sig' | 'nonce'> & { nonce?: string },
): BleEmergencyPayload {
  const nonce = payload.nonce ?? Math.random().toString(36).slice(2, 10);
  const unsigned: Omit<BleEmergencyPayload, 'sig'> = {
    ...payload,
    nonce,
  };
  return {
    ...unsigned,
    sig: computeBleIntegrityTag(unsigned),
  };
}

export function verifyBleEmergencyPayload(
  payload: BleEmergencyPayload,
  nowMs = Date.now(),
): { valid: boolean; reason?: string } {
  if (Math.abs(nowMs - payload.timestamp) > MAX_BLE_REPLAY_AGE_MS) {
    return { valid: false, reason: 'stale_or_replayed_timestamp' };
  }
  if (payload.sig) {
    const { sig, ...unsigned } = payload;
    if (computeBleIntegrityTag(unsigned) !== sig) {
      return { valid: false, reason: 'integrity_mismatch' };
    }
  }
  return { valid: true };
}

export class BleReplayGuard {
  private seenIds = new Map<string, number>();

  accept(alertId: string, timestamp: number, nowMs = Date.now()): boolean {
    if (Math.abs(nowMs - timestamp) > MAX_BLE_REPLAY_AGE_MS) {
      return false;
    }
    for (const [id, ts] of this.seenIds.entries()) {
      if (nowMs - ts > MAX_BLE_REPLAY_AGE_MS) {
        this.seenIds.delete(id);
      }
    }
    if (this.seenIds.has(alertId)) {
      return false;
    }
    this.seenIds.set(alertId, nowMs);
    return true;
  }
}

export function chunkBlePayload(payload: string, maxFrameBytes = 180): string[] {
  const safeMax = Math.max(20, maxFrameBytes);
  const encoder = new TextEncoder();
  if (encoder.encode(payload).length <= safeMax) {
    return [payload];
  }
  const msgId = Math.random().toString(36).slice(2, 8).toUpperCase();
  // Reserve ~22 bytes for "CHK|<msgId>|<idx>/<total>|"
  const sliceBudget = Math.max(8, safeMax - 24);
  const slices: string[] = [];
  let cursor = 0;
  while (cursor < payload.length) {
    let end = Math.min(payload.length, cursor + sliceBudget);
    while (end > cursor + 1 && encoder.encode(payload.slice(cursor, end)).length > sliceBudget) {
      end -= 1;
    }
    slices.push(payload.slice(cursor, end));
    cursor = end;
  }
  return slices.map((s, idx) => `CHK|${msgId}|${idx}/${slices.length}|${s}`);
}

export class BleChunkReassembler {
  private buffers = new Map<string, { total: number; parts: Map<number, string> }>();

  push(frame: string): { complete: boolean; payload?: string; msgId?: string } {
    if (!frame.startsWith('CHK|')) {
      return { complete: true, payload: frame };
    }
    const firstSep = frame.indexOf('|', 4);
    if (firstSep === -1) return { complete: false };
    const msgId = frame.slice(4, firstSep);
    const secondSep = frame.indexOf('|', firstSep + 1);
    if (secondSep === -1) return { complete: false };
    const indexPart = frame.slice(firstSep + 1, secondSep);
    const [idxStr, totalStr] = indexPart.split('/');
    const idx = Number(idxStr);
    const total = Number(totalStr);
    const slice = frame.slice(secondSep + 1);
    if (!Number.isInteger(idx) || !Number.isInteger(total) || total <= 0 || idx < 0 || idx >= total) {
      return { complete: false };
    }
    let entry = this.buffers.get(msgId);
    if (!entry) {
      entry = { total, parts: new Map() };
      this.buffers.set(msgId, entry);
    }
    entry.parts.set(idx, slice);
    if (entry.parts.size === entry.total) {
      const assembled = Array.from({ length: entry.total }, (_, i) => entry!.parts.get(i) ?? '').join('');
      this.buffers.delete(msgId);
      return { complete: true, payload: assembled, msgId };
    }
    return { complete: false, msgId };
  }
}

export function parseBleEmergencyPayload(raw: string): BleEmergencyPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<BleEmergencyPayload>;
    if (
      parsed.type !== 'SURAKSHAK_BLE_SOS' ||
      typeof parsed.alertId !== 'string' ||
      typeof parsed.message !== 'string' ||
      typeof parsed.senderId !== 'string'
    ) {
      return null;
    }
    return {
      type: 'SURAKSHAK_BLE_SOS',
      alertId: parsed.alertId,
      incidentId: parsed.incidentId ?? null,
      senderId: parsed.senderId,
      message: parsed.message,
      latitude: typeof parsed.latitude === 'number' ? parsed.latitude : null,
      longitude: typeof parsed.longitude === 'number' ? parsed.longitude : null,
      accuracy: typeof parsed.accuracy === 'number' ? parsed.accuracy : null,
      timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : Date.now(),
      nonce: typeof parsed.nonce === 'string' ? parsed.nonce : undefined,
      sig: typeof parsed.sig === 'string' ? parsed.sig : undefined,
    };
  } catch {
    return null;
  }
}

export function buildBleAppAck(alertId: string): string {
  return `ACK|${alertId}`;
}

export function parseBleAppAck(raw: string): string | null {
  if (!raw.startsWith('ACK|')) return null;
  const id = raw.slice(4).trim();
  return id || null;
}

export function parseBleServiceDataParticipantId(bytes: Uint8Array | null | undefined): string | null {
  if (!bytes || bytes.length === 0) return null;
  const decoded = new TextDecoder().decode(bytes).replace(/\0/g, '').trim();
  return decoded.length > 0 ? decoded : null;
}
