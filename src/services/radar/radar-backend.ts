import { Router, type Request, type Response } from 'express';
import { getApps as getAdminApps } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

export interface PresenceRecord {
  userId: string;
  displayName: string;
  discoverable: boolean;
  bleToken: string | null;
  bleTokenExpiresAt: number;
  discoveryMethod: 'ble' | 'backend' | 'hybrid';
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  shareLocationConsent: boolean;
  updatedAt: number;
}

export interface ConnectionRecord {
  id: string;
  fromUserId: string;
  fromDisplayName: string;
  toUserId: string;
  toDisplayName: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
  updatedAt: number;
}

export interface RadarMessageRecord {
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

export interface RadarSosEventRecord {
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
  recipientUserIds: string[];
  acknowledgments: Array<{
    userId: string;
    displayName: string;
    note: string;
    acknowledgedAt: number;
  }>;
  createdAt: number;
  expiresAt: number;
  endedAt?: number;
}

export interface RadarBackendState {
  presenceByUser: Map<string, PresenceRecord>;
  connections: Map<string, ConnectionRecord>;
  messagesByConv: Map<string, RadarMessageRecord[]>;
  seenClientMsgIds: Set<string>;
  rateLimitBuckets: Map<string, number[]>;
  blockedPairs: Set<string>;
  reports: Array<{ reporterId: string; targetUserId: string; reason: string; createdAt: number }>;
  pushTokensByUser: Map<string, Set<string>>;
  sosEvents: Map<string, RadarSosEventRecord>;
  sseClientsByUser: Map<string, Set<Response>>;
}

const PRESENCE_TTL_MS = 15 * 60_000;
const SOS_TTL_MS = 2 * 60 * 60_000;
const MESSAGE_RATE_LIMIT_MAX = 20;
const MESSAGE_RATE_LIMIT_WINDOW_MS = 60_000;

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function conversationKey(a: string, b: string): string {
  return [a, b].sort().join('::');
}

function blockKey(blocker: string, target: string): string {
  return `${blocker}>>${target}`;
}

function isBlockedEitherWay(state: RadarBackendState, a: string, b: string): boolean {
  return state.blockedPairs.has(blockKey(a, b)) || state.blockedPairs.has(blockKey(b, a));
}

function areConnected(state: RadarBackendState, a: string, b: string): boolean {
  for (const conn of state.connections.values()) {
    if (
      conn.status === 'accepted' &&
      ((conn.fromUserId === a && conn.toUserId === b) ||
        (conn.fromUserId === b && conn.toUserId === a))
    ) {
      return true;
    }
  }
  return false;
}

function hasActiveSosBetween(state: RadarBackendState, a: string, b: string): boolean {
  const now = Date.now();
  for (const sos of state.sosEvents.values()) {
    if (sos.status !== 'active' || sos.expiresAt < now) continue;
    if (
      (sos.senderId === a && sos.recipientUserIds.includes(b)) ||
      (sos.senderId === b && sos.recipientUserIds.includes(a))
    ) {
      return true;
    }
  }
  return false;
}

function emitSse(state: RadarBackendState, targetUserId: string, event: string, data: unknown): number {
  const clients = state.sseClientsByUser.get(targetUserId);
  if (!clients || clients.size === 0) return 0;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  let delivered = 0;
  for (const res of clients) {
    try {
      res.write(payload);
      delivered += 1;
    } catch {
      clients.delete(res);
    }
  }
  return delivered;
}

function cleanupExpired(state: RadarBackendState): void {
  const now = Date.now();
  for (const [uid, rec] of state.presenceByUser.entries()) {
    if (now - rec.updatedAt > PRESENCE_TTL_MS) {
      state.presenceByUser.delete(uid);
    }
  }
  for (const sos of state.sosEvents.values()) {
    if (sos.status === 'active' && sos.expiresAt < now) {
      sos.status = 'ended';
      sos.locationSharingActive = false;
      sos.endedAt = now;
    }
  }
}

async function dispatchFcmPush(tokens: string[], sosEventId: string, senderName: string): Promise<number> {
  if (tokens.length === 0 || getAdminApps().length === 0) return 0;
  try {
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      notification: {
        title: 'Surakshak Emergency Alert',
        body: `${senderName} needs immediate help. Open Surakshak to view.`,
      },
      data: {
        type: 'surakshak_sos',
        sosEventId,
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'surakshak_sos_alerts',
          visibility: 'private',
        },
      },
    });
    return res.successCount;
  } catch {
    return 0;
  }
}

export function createRadarBackendState(): RadarBackendState {
  return {
    presenceByUser: new Map(),
    connections: new Map(),
    messagesByConv: new Map(),
    seenClientMsgIds: new Set(),
    rateLimitBuckets: new Map(),
    blockedPairs: new Set(),
    reports: [],
    pushTokensByUser: new Map(),
    sosEvents: new Map(),
    sseClientsByUser: new Map(),
  };
}

export function createRadarRouter(
  requireAuth: (req: Request, res: Response) => Promise<string | null>,
  sharedState?: RadarBackendState,
): Router {
  const state = sharedState ?? createRadarBackendState();
  const router = Router();

  router.post('/presence', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    cleanupExpired(state);

    const body = (req.body ?? {}) as Partial<PresenceRecord>;
    const now = Date.now();
    const record: PresenceRecord = {
      userId,
      displayName:
        typeof body.displayName === 'string' && body.displayName.trim().length > 0
          ? body.displayName.trim().slice(0, 60)
          : 'Surakshak User',
      discoverable: Boolean(body.discoverable),
      bleToken:
        typeof body.bleToken === 'string' && body.bleToken.trim().length > 0
          ? body.bleToken.trim().slice(0, 32)
          : null,
      bleTokenExpiresAt: now + PRESENCE_TTL_MS,
      discoveryMethod:
        body.discoveryMethod === 'ble' || body.discoveryMethod === 'backend'
          ? body.discoveryMethod
          : 'hybrid',
      latitude:
        typeof body.latitude === 'number' && Number.isFinite(body.latitude) ? body.latitude : null,
      longitude:
        typeof body.longitude === 'number' && Number.isFinite(body.longitude) ? body.longitude : null,
      accuracy:
        typeof body.accuracy === 'number' && Number.isFinite(body.accuracy) ? body.accuracy : null,
      shareLocationConsent: Boolean(body.shareLocationConsent),
      updatedAt: now,
    };
    state.presenceByUser.set(userId, record);
    res.json({ ok: true, userId, expiresAt: record.bleTokenExpiresAt });
  });

  router.post('/resolve', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    cleanupExpired(state);

    const body = (req.body ?? {}) as {
      bleTokens?: string[];
      latitude?: number;
      longitude?: number;
      radiusMeters?: number;
    };
    const tokens = Array.isArray(body.bleTokens)
      ? body.bleTokens.map((t) => String(t).trim()).filter(Boolean)
      : [];
    const radiusMeters =
      typeof body.radiusMeters === 'number' && body.radiusMeters > 0
        ? Math.min(body.radiusMeters, 15_000)
        : 5_000;
    const myLat = typeof body.latitude === 'number' && Number.isFinite(body.latitude) ? body.latitude : null;
    const myLon = typeof body.longitude === 'number' && Number.isFinite(body.longitude) ? body.longitude : null;

    const users: Array<{
      userId: string;
      displayName: string;
      bleToken: string | null;
      discoveryMethod: 'ble' | 'backend' | 'hybrid';
      online: boolean;
      approxMeters: number | null;
      connectionStatus: 'none' | 'pending_outgoing' | 'pending_incoming' | 'accepted';
      shareLocationConsent: boolean;
      lastSeenAt: number;
    }> = [];

    for (const rec of state.presenceByUser.values()) {
      if (rec.userId === userId) continue;
      if (!rec.discoverable) continue;
      if (isBlockedEitherWay(state, userId, rec.userId)) continue;

      const matchedByBle =
        rec.bleToken !== null &&
        tokens.some(
          (tok) => tok === rec.bleToken || rec.bleToken?.startsWith(tok) || tok.startsWith(rec.bleToken ?? ''),
        );
      let approxMeters: number | null = null;
      if (myLat !== null && myLon !== null && rec.latitude !== null && rec.longitude !== null) {
        approxMeters = Math.round(haversineMeters(myLat, myLon, rec.latitude, rec.longitude));
      }
      const matchedByBackendGeo =
        approxMeters !== null && approxMeters <= radiusMeters;

      if (!matchedByBle && !matchedByBackendGeo && !areConnected(state, userId, rec.userId)) {
        continue;
      }

      let connStatus: 'none' | 'pending_outgoing' | 'pending_incoming' | 'accepted' = 'none';
      for (const conn of state.connections.values()) {
        if (conn.fromUserId === userId && conn.toUserId === rec.userId) {
          connStatus = conn.status === 'accepted' ? 'accepted' : conn.status === 'pending' ? 'pending_outgoing' : 'none';
        } else if (conn.fromUserId === rec.userId && conn.toUserId === userId) {
          connStatus = conn.status === 'accepted' ? 'accepted' : conn.status === 'pending' ? 'pending_incoming' : 'none';
        }
      }

      users.push({
        userId: rec.userId,
        displayName: rec.displayName,
        bleToken: matchedByBle ? rec.bleToken : null,
        discoveryMethod: matchedByBle ? 'ble' : 'backend',
        online: Date.now() - rec.updatedAt < 120_000,
        approxMeters: rec.shareLocationConsent ? approxMeters : null,
        connectionStatus: connStatus,
        shareLocationConsent: rec.shareLocationConsent,
        lastSeenAt: rec.updatedAt,
      });
    }

    res.json({ users });
  });

  router.post('/connections/request', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const body = (req.body ?? {}) as { targetUserId?: string; displayName?: string };
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
    if (!targetUserId || targetUserId === userId) {
      res.status(400).json({ error: 'Invalid target user' });
      return;
    }
    if (isBlockedEitherWay(state, userId, targetUserId)) {
      res.status(403).json({ error: 'Connection blocked' });
      return;
    }

    const fromPresence = state.presenceByUser.get(userId);
    const toPresence = state.presenceByUser.get(targetUserId);
    const key = conversationKey(userId, targetUserId);
    const existing = state.connections.get(key);
    if (existing && existing.status === 'accepted') {
      res.json({ connection: existing });
      return;
    }

    const now = Date.now();
    const record: ConnectionRecord = {
      id: key,
      fromUserId: userId,
      fromDisplayName:
        (typeof body.displayName === 'string' && body.displayName.trim()) ||
        fromPresence?.displayName ||
        'Surakshak User',
      toUserId: targetUserId,
      toDisplayName: toPresence?.displayName || 'Surakshak User',
      status: 'pending',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    state.connections.set(key, record);
    emitSse(state, targetUserId, 'connection_request', record);
    res.status(201).json({ connection: record });
  });

  router.post('/connections/respond', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const body = (req.body ?? {}) as { fromUserId?: string; accepted?: boolean };
    const fromUserId = typeof body.fromUserId === 'string' ? body.fromUserId.trim() : '';
    if (!fromUserId) {
      res.status(400).json({ error: 'fromUserId required' });
      return;
    }
    const key = conversationKey(userId, fromUserId);
    const conn = state.connections.get(key);
    if (!conn || conn.toUserId !== userId) {
      res.status(404).json({ error: 'Connection request not found' });
      return;
    }
    conn.status = body.accepted ? 'accepted' : 'rejected';
    conn.updatedAt = Date.now();
    state.connections.set(key, conn);
    emitSse(state, conn.fromUserId, 'connection_updated', conn);
    res.json({ connection: conn });
  });

  router.get('/connections', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const items = Array.from(state.connections.values()).filter(
      (c) =>
        (c.fromUserId === userId || c.toUserId === userId) &&
        !isBlockedEitherWay(state, c.fromUserId, c.toUserId),
    );
    res.json({ connections: items });
  });

  router.post('/messages', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const body = (req.body ?? {}) as {
      recipientId?: string;
      text?: string;
      clientMsgId?: string;
      kind?: 'chat' | 'sos_reply';
      sosEventId?: string;
      senderName?: string;
    };
    const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1000) : '';
    const clientMsgId =
      typeof body.clientMsgId === 'string' && body.clientMsgId.trim()
        ? body.clientMsgId.trim()
        : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    if (!recipientId || !text || recipientId === userId) {
      res.status(400).json({ error: 'Invalid recipient or empty message' });
      return;
    }
    if (isBlockedEitherWay(state, userId, recipientId)) {
      res.status(403).json({ error: 'Messaging blocked' });
      return;
    }
    if (!areConnected(state, userId, recipientId) && !hasActiveSosBetween(state, userId, recipientId)) {
      res.status(403).json({ error: 'Connection consent required before messaging' });
      return;
    }

    // Idempotency
    const convId = conversationKey(userId, recipientId);
    const list = state.messagesByConv.get(convId) ?? [];
    if (state.seenClientMsgIds.has(clientMsgId)) {
      const existing = list.find((m) => m.clientMsgId === clientMsgId);
      if (existing) {
        res.json({ message: existing, deduplicated: true });
        return;
      }
    }

    // Rate limiting
    const now = Date.now();
    const bucket = (state.rateLimitBuckets.get(userId) ?? []).filter(
      (ts) => now - ts < MESSAGE_RATE_LIMIT_WINDOW_MS,
    );
    if (bucket.length >= MESSAGE_RATE_LIMIT_MAX) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait before sending more messages.' });
      return;
    }
    bucket.push(now);
    state.rateLimitBuckets.set(userId, bucket);

    const deliveredCount = emitSse(state, recipientId, 'message', null); // probe online SSE count below
    void deliveredCount;

    const msg: RadarMessageRecord = {
      id: `rm_${now}_${Math.random().toString(36).slice(2, 7)}`,
      clientMsgId,
      conversationId: convId,
      senderId: userId,
      senderName:
        (typeof body.senderName === 'string' && body.senderName.trim()) ||
        state.presenceByUser.get(userId)?.displayName ||
        'Surakshak User',
      recipientId,
      text,
      kind: body.kind === 'sos_reply' ? 'sos_reply' : 'chat',
      sosEventId: body.sosEventId ?? null,
      status: 'sent',
      createdAt: now,
    };
    const sseDelivered = emitSse(state, recipientId, 'message', msg);
    if (sseDelivered > 0) {
      msg.status = 'delivered';
    }
    state.seenClientMsgIds.add(clientMsgId);
    list.push(msg);
    state.messagesByConv.set(convId, list.slice(-100));
    res.status(201).json({ message: msg });
  });

  router.get('/messages/:peerId', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const peerId = String(req.params.peerId ?? '').trim();
    if (!peerId || isBlockedEitherWay(state, userId, peerId)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    if (!areConnected(state, userId, peerId) && !hasActiveSosBetween(state, userId, peerId)) {
      res.status(403).json({ error: 'Not authorized to view conversation' });
      return;
    }
    const convId = conversationKey(userId, peerId);
    res.json({ messages: state.messagesByConv.get(convId) ?? [] });
  });

  router.post('/messages/:peerId/read', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const peerId = String(req.params.peerId ?? '').trim();
    const convId = conversationKey(userId, peerId);
    const list = state.messagesByConv.get(convId) ?? [];
    let updated = 0;
    for (const m of list) {
      if (m.recipientId === userId && m.status !== 'read') {
        m.status = 'read';
        updated += 1;
      }
    }
    if (updated > 0) {
      emitSse(state, peerId, 'messages_read', { byUserId: userId, conversationId: convId });
    }
    res.json({ updated });
  });

  router.post('/block', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const targetUserId = String((req.body as { targetUserId?: string })?.targetUserId ?? '').trim();
    if (!targetUserId || targetUserId === userId) {
      res.status(400).json({ error: 'Invalid target' });
      return;
    }
    state.blockedPairs.add(blockKey(userId, targetUserId));
    state.connections.delete(conversationKey(userId, targetUserId));
    res.json({ blocked: true, targetUserId });
  });

  router.post('/report', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const body = (req.body ?? {}) as { targetUserId?: string; reason?: string };
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : 'abuse';
    if (!targetUserId) {
      res.status(400).json({ error: 'targetUserId required' });
      return;
    }
    state.reports.push({ reporterId: userId, targetUserId, reason, createdAt: Date.now() });
    res.status(201).json({ reported: true });
  });

  router.post('/push-token', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const token = String((req.body as { token?: string })?.token ?? '').trim();
    if (!token) {
      res.status(400).json({ error: 'token required' });
      return;
    }
    const set = state.pushTokensByUser.get(userId) ?? new Set<string>();
    set.add(token);
    state.pushTokensByUser.set(userId, set);
    res.json({ registered: true });
  });

  router.delete('/push-token', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const token = String((req.body as { token?: string })?.token ?? '').trim();
    if (token) {
      state.pushTokensByUser.get(userId)?.delete(token);
    } else {
      state.pushTokensByUser.delete(userId);
    }
    res.json({ removed: true });
  });

  router.post('/sos', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    cleanupExpired(state);

    const body = (req.body ?? {}) as {
      sosEventId?: string;
      senderName?: string;
      locationStatus?: 'fresh' | 'last_known' | 'unavailable';
      latitude?: number | null;
      longitude?: number | null;
      accuracy?: number | null;
      locationTimestamp?: number | null;
      batteryPercent?: number | null;
      isCharging?: boolean | null;
      message?: string;
      localizedMessages?: Record<string, string>;
    };

    const sosEventId =
      typeof body.sosEventId === 'string' && body.sosEventId.trim()
        ? body.sosEventId.trim()
        : `SRK-SOS-${Date.now()}`;

    const existing = state.sosEvents.get(sosEventId);
    if (existing) {
      res.json({
        sosEvent: existing,
        inAppSentCount: existing.recipientUserIds.length,
        pushAcceptedCount: 0,
        deduplicated: true,
      });
      return;
    }

    const senderName =
      (typeof body.senderName === 'string' && body.senderName.trim()) ||
      state.presenceByUser.get(userId)?.displayName ||
      'Surakshak User';

    // Select eligible recipients: accepted connections + nearby discoverable users within 10km (excluding blocked)
    const recipients = new Set<string>();
    for (const conn of state.connections.values()) {
      if (conn.status !== 'accepted') continue;
      if (conn.fromUserId === userId && !isBlockedEitherWay(state, userId, conn.toUserId)) {
        recipients.add(conn.toUserId);
      } else if (conn.toUserId === userId && !isBlockedEitherWay(state, userId, conn.fromUserId)) {
        recipients.add(conn.fromUserId);
      }
    }
    const sLat = typeof body.latitude === 'number' && Number.isFinite(body.latitude) ? body.latitude : null;
    const sLon = typeof body.longitude === 'number' && Number.isFinite(body.longitude) ? body.longitude : null;
    for (const rec of state.presenceByUser.values()) {
      if (rec.userId === userId || !rec.discoverable) continue;
      if (isBlockedEitherWay(state, userId, rec.userId)) continue;
      if (sLat !== null && sLon !== null && rec.latitude !== null && rec.longitude !== null) {
        if (haversineMeters(sLat, sLon, rec.latitude, rec.longitude) <= 10_000) {
          recipients.add(rec.userId);
        }
      } else {
        recipients.add(rec.userId);
      }
    }

    const now = Date.now();
    const recipientIds = Array.from(recipients);
    const sosEvent: RadarSosEventRecord = {
      id: sosEventId,
      senderId: userId,
      senderName,
      status: 'active',
      locationSharingActive: sLat !== null && sLon !== null,
      locationStatus: body.locationStatus ?? (sLat !== null && sLon !== null ? 'fresh' : 'unavailable'),
      latitude: sLat,
      longitude: sLon,
      accuracy: typeof body.accuracy === 'number' ? body.accuracy : null,
      locationTimestamp: typeof body.locationTimestamp === 'number' ? body.locationTimestamp : now,
      batteryPercent: typeof body.batteryPercent === 'number' ? body.batteryPercent : null,
      isCharging: typeof body.isCharging === 'boolean' ? body.isCharging : null,
      message:
        typeof body.message === 'string' && body.message.trim()
          ? body.message.trim()
          : `SURAKSHAK EMERGENCY ALERT! ${senderName} needs immediate help.`,
      localizedMessages: body.localizedMessages,
      recipientUserIds: recipientIds,
      acknowledgments: [],
      createdAt: now,
      expiresAt: now + SOS_TTL_MS,
    };
    state.sosEvents.set(sosEventId, sosEvent);

    // Channel A: Real-time in-app emergency message + SSE popup to every eligible recipient
    const pushTokens: string[] = [];
    for (const rid of recipientIds) {
      const convId = conversationKey(userId, rid);
      const list = state.messagesByConv.get(convId) ?? [];
      const emergencyMsg: RadarMessageRecord = {
        id: `sos_msg_${now}_${rid.slice(0, 6)}`,
        clientMsgId: `sos_${sosEventId}_${rid}`,
        conversationId: convId,
        senderId: userId,
        senderName,
        recipientId: rid,
        text: sosEvent.message,
        kind: 'sos_alert',
        sosEventId,
        status: 'sent',
        createdAt: now,
      };
      const delivered = emitSse(state, rid, 'sos_alert', {
        sosEvent,
        emergencyMessage: emergencyMsg,
      });
      if (delivered > 0) {
        emergencyMsg.status = 'delivered';
      }
      list.push(emergencyMsg);
      state.messagesByConv.set(convId, list.slice(-100));

      const tokens = state.pushTokensByUser.get(rid);
      if (tokens) {
        pushTokens.push(...tokens);
      }
    }

    const pushAcceptedCount = await dispatchFcmPush(pushTokens, sosEventId, senderName);
    res.status(201).json({
      sosEvent,
      inAppSentCount: recipientIds.length,
      pushAcceptedCount,
    });
  });

  router.post('/sos/:id/acknowledge', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const sos = state.sosEvents.get(String(req.params.id ?? ''));
    if (!sos) {
      res.status(404).json({ error: 'SOS event not found' });
      return;
    }
    if (!sos.recipientUserIds.includes(userId) && sos.senderId !== userId) {
      res.status(403).json({ error: 'Not authorized for this SOS event' });
      return;
    }
    const body = (req.body ?? {}) as { displayName?: string; note?: string };
    const ack = {
      userId,
      displayName:
        (typeof body.displayName === 'string' && body.displayName.trim()) ||
        state.presenceByUser.get(userId)?.displayName ||
        'Surakshak Helper',
      note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : 'I Can Help',
      acknowledgedAt: Date.now(),
    };
    sos.acknowledgments = [...sos.acknowledgments.filter((a) => a.userId !== userId), ack];
    emitSse(state, sos.senderId, 'sos_acknowledged', { sosEventId: sos.id, acknowledgment: ack });
    res.json({ acknowledged: true, acknowledgment: ack });
  });

  router.post('/sos/:id/location', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const sos = state.sosEvents.get(String(req.params.id ?? ''));
    if (!sos || sos.senderId !== userId) {
      res.status(404).json({ error: 'SOS event not found' });
      return;
    }
    if (sos.status !== 'active') {
      res.status(410).json({ error: 'SOS has ended' });
      return;
    }
    const body = (req.body ?? {}) as {
      latitude?: number;
      longitude?: number;
      accuracy?: number | null;
      locationStatus?: 'fresh' | 'last_known';
    };
    if (typeof body.latitude !== 'number' || typeof body.longitude !== 'number') {
      res.status(400).json({ error: 'Valid coordinates required' });
      return;
    }
    sos.latitude = body.latitude;
    sos.longitude = body.longitude;
    sos.accuracy = typeof body.accuracy === 'number' ? body.accuracy : sos.accuracy;
    sos.locationStatus = body.locationStatus ?? 'fresh';
    sos.locationTimestamp = Date.now();
    sos.locationSharingActive = true;

    for (const rid of sos.recipientUserIds) {
      emitSse(state, rid, 'sos_location', {
        sosEventId: sos.id,
        latitude: sos.latitude,
        longitude: sos.longitude,
        accuracy: sos.accuracy,
        locationStatus: sos.locationStatus,
        locationTimestamp: sos.locationTimestamp,
      });
    }
    res.json({ updated: true, locationTimestamp: sos.locationTimestamp });
  });

  router.get('/sos/:id/location', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const sos = state.sosEvents.get(String(req.params.id ?? ''));
    if (!sos) {
      res.status(404).json({ error: 'SOS event not found' });
      return;
    }
    if (!sos.recipientUserIds.includes(userId) && sos.senderId !== userId) {
      res.status(403).json({ error: 'Unauthorized location access' });
      return;
    }
    if (sos.status !== 'active' || !sos.locationSharingActive) {
      res.status(410).json({ error: 'Location sharing stopped', status: sos.status });
      return;
    }
    res.json({
      sosEventId: sos.id,
      latitude: sos.latitude,
      longitude: sos.longitude,
      accuracy: sos.accuracy,
      locationStatus: sos.locationStatus,
      locationTimestamp: sos.locationTimestamp,
    });
  });

  router.post('/sos/:id/end', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const sos = state.sosEvents.get(String(req.params.id ?? ''));
    if (!sos || sos.senderId !== userId) {
      res.status(404).json({ error: 'SOS event not found' });
      return;
    }
    const reason = (req.body as { reason?: 'ended' | 'cancelled' })?.reason;
    sos.status = reason === 'cancelled' ? 'cancelled' : 'ended';
    sos.locationSharingActive = false;
    sos.endedAt = Date.now();
    for (const rid of sos.recipientUserIds) {
      emitSse(state, rid, 'sos_ended', { sosEventId: sos.id, status: sos.status });
    }
    res.json({ ended: true, status: sos.status, locationSharingActive: false });
  });

  router.get('/stream', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ userId })}\n\n`);

    const set = state.sseClientsByUser.get(userId) ?? new Set<Response>();
    set.add(res);
    state.sseClientsByUser.set(userId, set);

    req.on('close', () => {
      set.delete(res);
      if (set.size === 0) state.sseClientsByUser.delete(userId);
    });
  });

  return router;
}
