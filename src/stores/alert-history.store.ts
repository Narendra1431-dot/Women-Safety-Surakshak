import { create } from 'zustand';
import { STORAGE_KEYS } from '@/constants/storage';
import {
  ALERT_DEDUPE_WINDOW_MS,
  ALERT_HISTORY_STORAGE_LIMIT,
  makeAlertEventId,
  type AlertDeliveryStatus,
  type AlertEventType,
  type AlertHistoryQuery,
  type UnifiedAlertEvent,
} from '@/types/alert-history.types';
import type { Language } from '@/types/user.types';

export interface LogUnifiedAlertInput {
  type: AlertEventType;
  title: string;
  description: string;
  createdAt?: number;
  location?: { latitude: number; longitude: number; locationUrl?: string } | null;
  relatedId?: string | null;
  deliveryStatus?: AlertDeliveryStatus;
  contactsSummary?: string | null;
  dedupeKey?: string | null;
  language?: Language;
}

function readHistory(): UnifiedAlertEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.UNIFIED_ALERT_HISTORY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e): e is UnifiedAlertEvent => !!e && typeof (e as UnifiedAlertEvent).id === 'string')
      .slice(0, ALERT_HISTORY_STORAGE_LIMIT);
  } catch {
    return [];
  }
}

function persistHistory(events: UnifiedAlertEvent[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEYS.UNIFIED_ALERT_HISTORY,
      JSON.stringify(events.slice(0, ALERT_HISTORY_STORAGE_LIMIT)),
    );
  } catch {
    // ignore storage quota errors
  }
}

/** Pure helpers exported for tests and reuse. */

export function sortChronological(events: UnifiedAlertEvent[]): UnifiedAlertEvent[] {
  return [...events].sort((a, b) => b.createdAt - a.createdAt);
}

export function filterAlertEvents(
  events: UnifiedAlertEvent[],
  query: AlertHistoryQuery,
): UnifiedAlertEvent[] {
  let result = events;
  if (query.types && query.types.length > 0) {
    result = result.filter((e) => query.types!.includes(e.type));
  }
  if (query.fromMs !== undefined) {
    result = result.filter((e) => e.createdAt >= query.fromMs!);
  }
  if (query.toMs !== undefined) {
    result = result.filter((e) => e.createdAt <= query.toMs!);
  }
  if (query.search) {
    const needle = query.search.trim().toLowerCase();
    if (needle) {
      result = result.filter((e) =>
        [e.title, e.description, e.relatedId ?? '', e.contactsSummary ?? '', e.type]
          .join(' ')
          .toLowerCase()
          .includes(needle),
      );
    }
  }
  return result;
}

export function dedupeAlertEvents(events: UnifiedAlertEvent[]): UnifiedAlertEvent[] {
  const seen = new Set<string>();
  const kept: UnifiedAlertEvent[] = [];
  for (const event of sortChronological(events)) {
    if (event.dedupeKey) {
      const key = event.dedupeKey;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    kept.push(event);
  }
  return kept;
}

interface AlertHistoryStore {
  events: UnifiedAlertEvent[];
  logAlert: (input: LogUnifiedAlertInput) => UnifiedAlertEvent | null;
  updateAlert: (id: string, patch: Partial<Pick<UnifiedAlertEvent, 'deliveryStatus' | 'description' | 'title'>>) => void;
  clearHistory: () => void;
}

export const useAlertHistoryStore = create<AlertHistoryStore>((set, get) => ({
  events: readHistory(),

  logAlert: (input) => {
    const createdAt = input.createdAt ?? Date.now();
    const dedupeKey = input.dedupeKey ?? null;
    if (dedupeKey) {
      const duplicate = get().events.some(
        (e) =>
          e.dedupeKey === dedupeKey &&
          Math.abs(e.createdAt - createdAt) <= ALERT_DEDUPE_WINDOW_MS,
      );
      if (duplicate) return null;
    }
    const event: UnifiedAlertEvent = {
      id: makeAlertEventId(createdAt),
      type: input.type,
      createdAt,
      title: input.title,
      description: input.description,
      location: input.location
        ? {
            latitude: input.location.latitude,
            longitude: input.location.longitude,
            locationUrl: input.location.locationUrl,
          }
        : null,
      relatedId: input.relatedId ?? null,
      deliveryStatus: input.deliveryStatus ?? 'pending',
      contactsSummary: input.contactsSummary ?? null,
      dedupeKey,
      language: input.language ?? 'en',
    };
    // Cap storage; drop oldest beyond limit.
    const next = sortChronological([event, ...get().events]).slice(0, ALERT_HISTORY_STORAGE_LIMIT);
    persistHistory(next);
    set({ events: next });
    return event;
  },

  updateAlert: (id, patch) => {
    const next = get().events.map((e) => (e.id === id ? { ...e, ...patch } : e));
    persistHistory(next);
    set({ events: next });
  },

  clearHistory: () => {
    persistHistory([]);
    set({ events: [] });
  },
}));
