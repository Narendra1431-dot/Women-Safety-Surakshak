import { buildAuthorizedHeaders } from '@/services/cloud/auth-headers';
import type { IncidentAttachment, VoiceTranscription } from '@/types/emergency.types';
import type { UnsafeAreaCategory } from '@/types/location.types';

export type IncidentSendPhase =
  | 'idle'
  | 'preparing'
  | 'sending'
  | 'sent_to_server'
  | 'delivered'
  | 'acknowledged'
  | 'failed'
  | 'retrying';

export interface IncidentSummaryInput {
  incidentId: string;
  reporterName: string;
  category: UnsafeAreaCategory | string;
  description: string;
  transcriptText?: string | null;
  incidentAt: number;
  locationLabel: string;
  latitude?: number | null;
  longitude?: number | null;
  attachments?: IncidentAttachment[];
  statusLabel: string;
}

export function formatIncidentSummaryMessage(input: IncidentSummaryInput): string {
  const hasCoords =
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude);
  const mapLine = hasCoords
    ? `https://maps.google.com/?q=${input.latitude},${input.longitude}`
    : 'Unavailable';
  const descParts = [input.description.trim()];
  if (
    input.transcriptText &&
    input.transcriptText.trim() &&
    !input.description.includes(input.transcriptText.trim())
  ) {
    descParts.push(`Transcript: ${input.transcriptText.trim()}`);
  }
  const attList =
    input.attachments && input.attachments.length > 0
      ? input.attachments.map((a) => `${a.name} (${a.type})`).join(', ')
      : 'None';

  return [
    'SURAKSHAK — EMERGENCY INCIDENT REPORT',
    '',
    `Incident ID: ${input.incidentId}`,
    `Reporter: ${input.reporterName || 'Surakshak User'}`,
    `Incident: ${String(input.category).replace(/_/g, ' ')}`,
    `Description: ${descParts.filter(Boolean).join(' | ') || 'No description'}`,
    `Time: ${new Date(input.incidentAt).toLocaleString('en-IN')}`,
    `Location: ${input.locationLabel || 'Unavailable'}`,
    `Map: ${mapLine}`,
    `Attachments: ${attList}`,
    `Status: ${input.statusLabel}`,
  ].join('\n');
}

export async function uploadPrivateIncidentAttachment(
  userId: string,
  incidentId: string,
  attachment: IncidentAttachment,
): Promise<{
  ok: boolean;
  privateAccessPath?: string;
  tokenExpiresAt?: number;
  error?: string;
}> {
  if (typeof fetch !== 'function') return { ok: false, error: 'fetch_unavailable' };
  try {
    const res = await fetch(`/api/incidents/${encodeURIComponent(incidentId)}/attachments`, {
      method: 'POST',
      headers: await buildAuthorizedHeaders(userId),
      body: JSON.stringify({
        id: attachment.id,
        name: attachment.name,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
        type: attachment.type,
        dataUrl: attachment.dataUrl,
        durationSeconds: attachment.durationSeconds,
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: err.error || `http_${res.status}` };
    }
    const data = (await res.json()) as {
      attachment?: { privateAccessPath?: string; tokenExpiresAt?: number };
    };
    return {
      ok: true,
      privateAccessPath: data.attachment?.privateAccessPath,
      tokenExpiresAt: data.attachment?.tokenExpiresAt,
    };
  } catch {
    return { ok: false, error: 'network_error' };
  }
}

export async function dispatchIncidentToRecipients(
  userId: string,
  incidentId: string,
  senderName: string,
  recipientUserIds: string[],
): Promise<{ ok: boolean; sentCount: number }> {
  if (typeof fetch !== 'function') return { ok: false, sentCount: 0 };
  try {
    const res = await fetch(`/api/incidents/${encodeURIComponent(incidentId)}/dispatch`, {
      method: 'POST',
      headers: await buildAuthorizedHeaders(userId),
      body: JSON.stringify({ senderName, recipientUserIds }),
    });
    if (!res.ok) return { ok: false, sentCount: 0 };
    const data = (await res.json()) as { sentCount?: number };
    return { ok: true, sentCount: data.sentCount ?? 0 };
  } catch {
    return { ok: false, sentCount: 0 };
  }
}

export async function sendIncidentVoiceOrTextReply(params: {
  userId: string;
  incidentId: string;
  senderName: string;
  text: string;
  voiceAttachmentId?: string | null;
  voiceDurationSeconds?: number | null;
  transcript?: string | null;
}): Promise<{ ok: boolean }> {
  if (typeof fetch !== 'function') return { ok: false };
  try {
    const res = await fetch(`/api/incidents/${encodeURIComponent(params.incidentId)}/messages`, {
      method: 'POST',
      headers: await buildAuthorizedHeaders(params.userId),
      body: JSON.stringify({
        senderName: params.senderName,
        text: params.text,
        voiceAttachmentId: params.voiceAttachmentId ?? null,
        voiceDurationSeconds: params.voiceDurationSeconds ?? null,
        transcript: params.transcript ?? null,
      }),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export function buildTranscriptionRecord(
  transcript: string,
  language: 'en' | 'te' | 'hi' | 'mr' | 'auto',
  confidence = 0.9,
): VoiceTranscription {
  const now = Date.now();
  return {
    id: `trn_${now}_${Math.random().toString(36).slice(2, 6)}`,
    attachmentId: '',
    transcript: transcript.trim(),
    language,
    confidence,
    isEdited: false,
    createdAt: now,
    updatedAt: now,
  };
}
