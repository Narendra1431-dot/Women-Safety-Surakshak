// Bug 10 — Unified Alert History model
// One normalized, persistent event log for every safety-relevant event in the app.
// NOTE: deliveryStatus reflects only what the local implementation can actually
// observe (composer/dialer handoff, local queue). We never fabricate SMS
// delivery receipts — see ALERT_DELIVERY_STATUS docs below.

import type { Language } from '@/types/user.types';

export type AlertEventType =
  | 'sos_triggered'
  | 'sos_cancelled'
  | 'sos_dispatch_failed'
  | 'journey_started'
  | 'journey_arrival'
  | 'journey_safety_event'
  | 'journey_escalated'
  | 'stationary_alert'
  | 'unsafe_zone_proximity'
  | 'sms_handoff'
  | 'radar_emergency';

/**
 * Accurate, implementation-backed statuses only:
 * - handoff_started: the SMS composer / dialer was actually opened for the user
 * - pending: queued locally, dispatch not yet completed
 * - failed: dispatch attempt failed and this is known locally
 * - confirmed: only used when the local implementation genuinely confirmed
 *   delivery (never fabricated for SMS composer handoffs)
 */
export type AlertDeliveryStatus = 'handoff_started' | 'pending' | 'failed' | 'confirmed';

export interface AlertLocationSnapshot {
  latitude: number;
  longitude: number;
  locationUrl?: string;
}

export interface UnifiedAlertEvent {
  id: string;
  type: AlertEventType;
  createdAt: number;
  title: string;
  description: string;
  location: AlertLocationSnapshot | null;
  /** Related SOS incident id, journey id, check-in session id etc. */
  relatedId: string | null;
  deliveryStatus: AlertDeliveryStatus;
  /** Minimal safe contact info (masked numbers / names). Never raw unmasked PII dumps. */
  contactsSummary: string | null;
  /** Stable dedupe fingerprint; identical key inside window is not logged twice. */
  dedupeKey: string | null;
  language: Language;
}

export interface AlertHistoryQuery {
  search?: string;
  types?: AlertEventType[];
  /** Inclusive range on createdAt (ms). */
  fromMs?: number;
  toMs?: number;
}

export const ALERT_HISTORY_STORAGE_LIMIT = 200;
/** Two events with the same dedupeKey inside this window count as duplicates. */
export const ALERT_DEDUPE_WINDOW_MS = 15_000;

export function makeAlertEventId(nowMs = Date.now()): string {
  return `evt_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
}
