import { buildAuthorizedHeaders } from '@/services/cloud/auth-headers';
import type { Language } from '@/types/user.types';

export interface VerifiedSurakshakUser {
  userId: string;
  displayName: string;
  bleToken: string | null;
  discoveryMethod: 'ble' | 'backend' | 'hybrid';
  online: boolean;
  approxMeters: number | null;
  connectionStatus: 'none' | 'pending_outgoing' | 'pending_incoming' | 'accepted';
  shareLocationConsent: boolean;
  lastSeenAt: number;
}

export interface RadarChatMessage {
  id: string;
  clientMsgId: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  text: string;
  kind: 'chat' | 'sos_alert' | 'sos_reply';
  sosEventId?: string | null;
  status: 'sent' | 'delivered' | 'read';
  createdAt: number;
}

export interface IncomingSosAlertEvent {
  id: string;
  senderId: string;
  senderName: string;
  status: 'active' | 'ended' | 'cancelled';
  locationSharingActive: boolean;
  locationStatus: 'fresh' | 'last_known' | 'unavailable';
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  locationTimestamp: number | null;
  batteryPercent: number | null;
  isCharging: boolean | null;
  message: string;
  localizedMessages?: Record<string, string>;
  acknowledgments: Array<{
    userId: string;
    displayName: string;
    note: string;
    acknowledgedAt: number;
  }>;
  createdAt: number;
}

const OFFLINE_MSG_QUEUE_KEY = 'surakshak_radar_offline_msgs';

async function authHeaders(userId: string): Promise<Record<string, string>> {
  return buildAuthorizedHeaders(userId);
}

export function buildLocalizedRadarSosMessage(params: {
  senderName: string;
  language: Language;
  locationUrl: string | null;
  locationStatus: 'fresh' | 'last_known' | 'unavailable';
  timestamp: number;
}): string {
  const timeStr = new Date(params.timestamp).toLocaleString('en-IN');
  const loc = params.locationUrl || 'Unavailable';
  const statusMap: Record<Language, Record<'fresh' | 'last_known' | 'unavailable', string>> = {
    en: { fresh: 'Fresh GPS', last_known: 'Last Known', unavailable: 'Unavailable' },
    te: { fresh: 'తాజా GPS', last_known: 'చివరిగా తెలిసినది', unavailable: 'అందుబాటులో లేదు' },
    hi: { fresh: 'ताज़ा GPS', last_known: 'अंतिम ज्ञात', unavailable: 'उपलब्ध नहीं' },
    mr: { fresh: 'ताजे GPS', last_known: 'शेवटचे ज्ञात', unavailable: 'उपलब्ध नाही' },
  };
  const statusLabel = statusMap[params.language]?.[params.locationStatus] ?? statusMap.en[params.locationStatus];

  switch (params.language) {
    case 'te':
      return `SURAKSHAK అత్యవసర హెచ్చరిక!\nసమీపంలోని సురక్షక్ వినియోగదారుకు సహాయం అవసరం.\nవినియోగదారు: ${params.senderName}\nసమయం: ${timeStr}\nస్థానం: ${loc}\nస్థాన స్థితి: ${statusLabel}\nదయచేసి Surakshak తెరిచి స్పందించండి.`;
    case 'hi':
      return `SURAKSHAK आपातकालीन अलर्ट!\nपास के एक सुरक्षक उपयोगकर्ता को मदद की ज़रूरत है।\nउपयोगकर्ता: ${params.senderName}\nसमय: ${timeStr}\nस्थान: ${loc}\nस्थान स्थिति: ${statusLabel}\nकृपया Surakshak खोलें और जवाब दें।`;
    case 'mr':
      return `SURAKSHAK आणीबाणी सूचना!\nजवळच्या सुरक्षक वापरकर्त्याला मदतीची गरज आहे.\nवापरकर्ता: ${params.senderName}\nवेळ: ${timeStr}\nस्थान: ${loc}\nस्थान स्थिती: ${statusLabel}\nकृपया Surakshak उघडून प्रतिसाद द्या.`;
    default:
      return `SURAKSHAK EMERGENCY ALERT!\nA nearby Surakshak user needs help.\nUser: ${params.senderName}\nTime: ${timeStr}\nLocation: ${loc}\nLocation Status: ${statusLabel}\nPlease open Surakshak to view the emergency and respond.`;
  }
}

export function enqueueOfflineRadarMessage(item: {
  recipientId: string;
  text: string;
  clientMsgId: string;
  kind?: 'chat' | 'sos_reply';
  sosEventId?: string;
  senderName?: string;
}): void {
  try {
    const raw = localStorage.getItem(OFFLINE_MSG_QUEUE_KEY);
    const queue = raw ? (JSON.parse(raw) as unknown[]) : [];
    queue.push(item);
    localStorage.setItem(OFFLINE_MSG_QUEUE_KEY, JSON.stringify(queue.slice(-50)));
  } catch {
    // ignore storage errors
  }
}

export function readOfflineRadarMessageQueue(): Array<{
  recipientId: string;
  text: string;
  clientMsgId: string;
  kind?: 'chat' | 'sos_reply';
  sosEventId?: string;
  senderName?: string;
}> {
  try {
    const raw = localStorage.getItem(OFFLINE_MSG_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearOfflineRadarMessageQueue(): void {
  try {
    localStorage.removeItem(OFFLINE_MSG_QUEUE_KEY);
  } catch {
    // ignore
  }
}

export async function publishRadarPresence(
  userId: string,
  payload: {
    displayName: string;
    discoverable: boolean;
    bleToken: string | null;
    discoveryMethod: 'ble' | 'backend' | 'hybrid';
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
    shareLocationConsent: boolean;
  },
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch('/api/radar/presence', {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function resolveNearbySurakshakUsers(
  userId: string,
  payload: {
    bleTokens: string[];
    latitude?: number | null;
    longitude?: number | null;
    radiusMeters?: number;
  },
): Promise<VerifiedSurakshakUser[]> {
  if (typeof fetch !== 'function') return [];
  try {
    const res = await fetch('/api/radar/resolve', {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify({
        bleTokens: payload.bleTokens,
        latitude: payload.latitude ?? undefined,
        longitude: payload.longitude ?? undefined,
        radiusMeters: payload.radiusMeters ?? 5000,
      }),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { users?: VerifiedSurakshakUser[] };
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return [];
  }
}

export async function sendConnectionRequestApi(
  userId: string,
  targetUserId: string,
  displayName: string,
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch('/api/radar/connections/request', {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify({ targetUserId, displayName }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function respondConnectionRequestApi(
  userId: string,
  fromUserId: string,
  accepted: boolean,
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch('/api/radar/connections/respond', {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify({ fromUserId, accepted }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendRadarMessageApi(
  userId: string,
  payload: {
    recipientId: string;
    text: string;
    clientMsgId: string;
    kind?: 'chat' | 'sos_reply';
    sosEventId?: string;
    senderName?: string;
  },
): Promise<{ ok: boolean; message?: RadarChatMessage; error?: string }> {
  if (typeof fetch !== 'function') return { ok: false, error: 'fetch_unavailable' };
  try {
    const res = await fetch('/api/radar/messages', {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: err.error || `http_${res.status}` };
    }
    const data = (await res.json()) as { message?: RadarChatMessage };
    return { ok: true, message: data.message };
  } catch {
    return { ok: false, error: 'network_error' };
  }
}

export async function fetchRadarMessagesApi(
  userId: string,
  peerId: string,
): Promise<RadarChatMessage[]> {
  if (typeof fetch !== 'function') return [];
  try {
    const res = await fetch(`/api/radar/messages/${encodeURIComponent(peerId)}`, {
      headers: await authHeaders(userId),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { messages?: RadarChatMessage[] };
    return Array.isArray(data.messages) ? data.messages : [];
  } catch {
    return [];
  }
}

export async function blockRadarUserApi(userId: string, targetUserId: string): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch('/api/radar/block', {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify({ targetUserId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function reportRadarUserApi(
  userId: string,
  targetUserId: string,
  reason: string,
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch('/api/radar/report', {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify({ targetUserId, reason }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function broadcastRadarSosApi(
  userId: string,
  payload: {
    sosEventId: string;
    senderName: string;
    locationStatus: 'fresh' | 'last_known' | 'unavailable';
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
    locationTimestamp: number | null;
    batteryPercent: number | null;
    isCharging: boolean | null;
    message: string;
    localizedMessages?: Record<string, string>;
  },
): Promise<{ ok: boolean; inAppSentCount: number; pushAcceptedCount: number }> {
  if (typeof fetch !== 'function') {
    return { ok: false, inAppSentCount: 0, pushAcceptedCount: 0 };
  }
  try {
    const res = await fetch('/api/radar/sos', {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false, inAppSentCount: 0, pushAcceptedCount: 0 };
    const data = (await res.json()) as { inAppSentCount?: number; pushAcceptedCount?: number };
    return {
      ok: true,
      inAppSentCount: data.inAppSentCount ?? 0,
      pushAcceptedCount: data.pushAcceptedCount ?? 0,
    };
  } catch {
    return { ok: false, inAppSentCount: 0, pushAcceptedCount: 0 };
  }
}

export async function acknowledgeRadarSosApi(
  userId: string,
  sosEventId: string,
  displayName: string,
  note = 'I Can Help',
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch(`/api/radar/sos/${encodeURIComponent(sosEventId)}/acknowledge`, {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify({ displayName, note }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function updateRadarSosLocationApi(
  userId: string,
  sosEventId: string,
  payload: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    locationStatus?: 'fresh' | 'last_known';
  },
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch(`/api/radar/sos/${encodeURIComponent(sosEventId)}/location`, {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function endRadarSosApi(
  userId: string,
  sosEventId: string,
  reason: 'ended' | 'cancelled' = 'ended',
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch(`/api/radar/sos/${encodeURIComponent(sosEventId)}/end`, {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify({ reason }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
