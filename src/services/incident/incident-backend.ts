import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';

export interface PrivateAttachmentRecord {
  id: string;
  incidentId: string;
  ownerId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  type: 'photo' | 'video' | 'audio' | 'document' | 'voice_note';
  dataUrl: string;
  durationSeconds?: number;
  accessToken: string;
  tokenExpiresAt: number;
  createdAt: number;
}

export interface IncidentMessageRecord {
  id: string;
  incidentId: string;
  senderId: string;
  senderName: string;
  text: string;
  voiceAttachmentId?: string | null;
  voiceDurationSeconds?: number | null;
  transcript?: string | null;
  status: 'sent' | 'delivered';
  createdAt: number;
}

export interface IncidentDispatchRecord {
  incidentId: string;
  senderId: string;
  senderName: string;
  recipientUserIds: string[];
  acknowledgments: Array<{ userId: string; displayName: string; acknowledgedAt: number }>;
  createdAt: number;
}

export interface IncidentCommBackendState {
  attachments: Map<string, PrivateAttachmentRecord>;
  dispatches: Map<string, IncidentDispatchRecord>;
  messages: Map<string, IncidentMessageRecord[]>;
}

const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/', 'application/pdf', 'text/plain', 'text/csv'];
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const TOKEN_TTL_MS = 30 * 60_000;

export function createIncidentCommBackendState(): IncidentCommBackendState {
  return {
    attachments: new Map(),
    dispatches: new Map(),
    messages: new Map(),
  };
}

export function createIncidentCommRouter(
  requireAuth: (req: Request, res: Response) => Promise<string | null>,
  sharedState?: IncidentCommBackendState,
): Router {
  const state = sharedState ?? createIncidentCommBackendState();
  const router = Router();

  router.post('/:id/attachments', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const incidentId = String(req.params.id ?? '').trim();
    const body = (req.body ?? {}) as Partial<PrivateAttachmentRecord>;

    const mimeType = String(body.mimeType ?? '').toLowerCase();
    const sizeBytes = Number(body.sizeBytes ?? 0);
    if (!ALLOWED_MIME_PREFIXES.some((p) => mimeType.startsWith(p))) {
      res.status(400).json({ error: 'Unsupported attachment MIME type.' });
      return;
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_ATTACHMENT_BYTES) {
      res.status(400).json({ error: 'Attachment size invalid or exceeds 20 MB limit.' });
      return;
    }

    const now = Date.now();
    const attId = body.id?.trim() || `att_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const accessToken = crypto.randomBytes(16).toString('hex');
    const rec: PrivateAttachmentRecord = {
      id: attId,
      incidentId,
      ownerId: userId,
      name: String(body.name ?? 'evidence').slice(0, 120),
      mimeType,
      sizeBytes,
      type: body.type ?? 'document',
      dataUrl: String(body.dataUrl ?? ''),
      durationSeconds: typeof body.durationSeconds === 'number' ? body.durationSeconds : undefined,
      accessToken,
      tokenExpiresAt: now + TOKEN_TTL_MS,
      createdAt: now,
    };
    state.attachments.set(attId, rec);
    res.status(201).json({
      attachment: {
        id: rec.id,
        incidentId: rec.incidentId,
        name: rec.name,
        mimeType: rec.mimeType,
        sizeBytes: rec.sizeBytes,
        type: rec.type,
        durationSeconds: rec.durationSeconds,
        uploadStatus: 'uploaded',
        privateAccessPath: `/api/incidents/${encodeURIComponent(incidentId)}/attachments/${encodeURIComponent(attId)}?token=${accessToken}`,
        tokenExpiresAt: rec.tokenExpiresAt,
      },
    });
  });

  router.get('/:id/attachments/:attId', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const incidentId = String(req.params.id ?? '').trim();
    const attId = String(req.params.attId ?? '').trim();
    const token = String(req.query.token ?? '').trim();

    const rec = state.attachments.get(attId);
    if (!rec || rec.incidentId !== incidentId) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }
    const dispatch = state.dispatches.get(incidentId);
    const isAuthorizedUser =
      rec.ownerId === userId || (dispatch ? dispatch.recipientUserIds.includes(userId) : false);
    if (!isAuthorizedUser || token !== rec.accessToken) {
      res.status(403).json({ error: 'Unauthorized attachment access.' });
      return;
    }
    if (Date.now() > rec.tokenExpiresAt) {
      res.status(410).json({ error: 'Signed attachment token expired.' });
      return;
    }
    res.json({
      id: rec.id,
      name: rec.name,
      mimeType: rec.mimeType,
      sizeBytes: rec.sizeBytes,
      dataUrl: rec.dataUrl,
      durationSeconds: rec.durationSeconds,
    });
  });

  router.post('/:id/dispatch', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const incidentId = String(req.params.id ?? '').trim();
    const body = (req.body ?? {}) as {
      senderName?: string;
      recipientUserIds?: string[];
    };

    const existing = state.dispatches.get(incidentId);
    if (existing) {
      res.json({ dispatch: existing, deduplicated: true });
      return;
    }

    const recipients = Array.isArray(body.recipientUserIds)
      ? body.recipientUserIds.map((id) => String(id).trim()).filter((id) => id && id !== userId)
      : [];

    const record: IncidentDispatchRecord = {
      incidentId,
      senderId: userId,
      senderName: body.senderName?.trim() || 'Surakshak User',
      recipientUserIds: recipients,
      acknowledgments: [],
      createdAt: Date.now(),
    };
    state.dispatches.set(incidentId, record);
    res.status(201).json({
      dispatch: record,
      sentCount: recipients.length,
    });
  });

  router.post('/:id/acknowledge', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const incidentId = String(req.params.id ?? '').trim();
    const dispatch = state.dispatches.get(incidentId);
    if (!dispatch) {
      res.status(404).json({ error: 'Incident dispatch not found.' });
      return;
    }
    if (!dispatch.recipientUserIds.includes(userId) && dispatch.senderId !== userId) {
      res.status(403).json({ error: 'Not authorized to acknowledge this incident.' });
      return;
    }
    const displayName =
      String((req.body as { displayName?: string })?.displayName ?? '').trim() || 'Surakshak Helper';
    const ack = { userId, displayName, acknowledgedAt: Date.now() };
    dispatch.acknowledgments = [
      ...dispatch.acknowledgments.filter((a) => a.userId !== userId),
      ack,
    ];
    res.json({ acknowledged: true, acknowledgment: ack, acknowledgments: dispatch.acknowledgments });
  });

  router.post('/:id/messages', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const incidentId = String(req.params.id ?? '').trim();
    const dispatch = state.dispatches.get(incidentId);
    if (
      dispatch &&
      dispatch.senderId !== userId &&
      !dispatch.recipientUserIds.includes(userId)
    ) {
      res.status(403).json({ error: 'Not authorized for this incident conversation.' });
      return;
    }
    const body = (req.body ?? {}) as {
      senderName?: string;
      text?: string;
      voiceAttachmentId?: string | null;
      voiceDurationSeconds?: number | null;
      transcript?: string | null;
    };
    const text = String(body.text ?? body.transcript ?? '').trim();
    if (!text && !body.voiceAttachmentId) {
      res.status(400).json({ error: 'Message text or voice attachment is required.' });
      return;
    }
    const msg: IncidentMessageRecord = {
      id: `imsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      incidentId,
      senderId: userId,
      senderName: body.senderName?.trim() || 'Surakshak User',
      text,
      voiceAttachmentId: body.voiceAttachmentId ?? null,
      voiceDurationSeconds: body.voiceDurationSeconds ?? null,
      transcript: body.transcript ?? null,
      status: 'sent',
      createdAt: Date.now(),
    };
    const list = state.messages.get(incidentId) ?? [];
    list.push(msg);
    state.messages.set(incidentId, list.slice(-100));
    res.status(201).json({ message: msg });
  });

  router.get('/:id/messages', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;
    const incidentId = String(req.params.id ?? '').trim();
    const dispatch = state.dispatches.get(incidentId);
    if (
      dispatch &&
      dispatch.senderId !== userId &&
      !dispatch.recipientUserIds.includes(userId)
    ) {
      res.status(403).json({ error: 'Not authorized to view incident messages.' });
      return;
    }
    res.json({ messages: state.messages.get(incidentId) ?? [] });
  });

  return router;
}
