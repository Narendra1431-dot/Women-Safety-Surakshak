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
