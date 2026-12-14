import { create } from 'zustand';
import { STORAGE_KEYS } from '@/constants/storage';

export type SyncStatus =
  | 'LOCAL_ONLY'
  | 'PENDING_SYNC'
  | 'SYNCING'
  | 'SYNCED'
  | 'FAILED'
  | 'CONFLICT'
  | 'NOT_CONFIGURED';

export type SyncCollectionName =
  | 'users'
  | 'user_settings'
  | 'emergency_contacts'
  | 'journey_sessions'
  | 'safety_alerts'
  | 'recordings';

export interface CloudSyncQueueItem {
  id: string;
  collection: SyncCollectionName;
  docId: string;
  userId: string;
  payload: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
  localUpdatedAt: number;
  syncStatus: SyncStatus;
  schemaVersion: number;
  retryCount: number;
  nextRetryAt: number;
  lastError?: string;
}

export interface CloudPrivacyConsent {
  safetySettings: boolean;
  emergencyContacts: boolean;
  journeySummaries: boolean;
  safetyAlerts: boolean;
  locationSharing: boolean;
  audioRecordingBackup: boolean;
  diagnosticReports: boolean;
}

export interface CloudAuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export const DEFAULT_CLOUD_PRIVACY_CONSENT: CloudPrivacyConsent = {
  safetySettings: false,
  emergencyContacts: false,
  journeySummaries: false,
  safetyAlerts: false,
  locationSharing: false,
  audioRecordingBackup: false,
  diagnosticReports: false,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

interface CloudSyncStore {
  firebaseConfigured: boolean;
  authUser: CloudAuthUser | null;
  authLoading: boolean;
  authError: string | null;

  syncStatus: SyncStatus;
  lastSuccessfulSyncAt: number | null;
  lastError: string | null;
  isOnline: boolean;
  queue: CloudSyncQueueItem[];
  consent: CloudPrivacyConsent;

  setFirebaseConfigured: (configured: boolean) => void;
  setAuthUser: (user: CloudAuthUser | null) => void;
  setAuthLoading: (loading: boolean) => void;
  setAuthError: (error: string | null) => void;
  setOnline: (online: boolean) => void;
  setSyncState: (patch: {
    syncStatus?: SyncStatus;
    lastSuccessfulSyncAt?: number | null;
    lastError?: string | null;
  }) => void;
  enqueueWrite: (
    item: Omit<
      CloudSyncQueueItem,
      'id' | 'createdAt' | 'updatedAt' | 'syncStatus' | 'retryCount' | 'nextRetryAt'
    >,
  ) => CloudSyncQueueItem;
  markItemStatus: (
    id: string,
    status: SyncStatus,
    options?: { error?: string; incrementRetry?: boolean; nextRetryAt?: number },
  ) => void;
  removeQueueItem: (id: string) => void;
  clearQueue: () => void;
  setConsent: (key: keyof CloudPrivacyConsent, value: boolean) => void;
  resetConsent: () => void;
}

export const useCloudSyncStore = create<CloudSyncStore>((set, get) => {
  const initialQueue = readJson<CloudSyncQueueItem[]>(STORAGE_KEYS.CLOUD_SYNC_QUEUE, []);
  const initialState = readJson<{
    lastSuccessfulSyncAt?: number | null;
    syncStatus?: SyncStatus;
  }>(STORAGE_KEYS.CLOUD_SYNC_STATE, {});
  const initialConsent = {
    ...DEFAULT_CLOUD_PRIVACY_CONSENT,
    ...readJson<Partial<CloudPrivacyConsent>>(STORAGE_KEYS.CLOUD_PRIVACY_CONSENT, {}),
  };

  return {
    firebaseConfigured: false,
    authUser: null,
    authLoading: false,
    authError: null,

    syncStatus: initialState.syncStatus ?? 'LOCAL_ONLY',
    lastSuccessfulSyncAt: initialState.lastSuccessfulSyncAt ?? null,
    lastError: null,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    queue: Array.isArray(initialQueue) ? initialQueue : [],
    consent: initialConsent,

    setFirebaseConfigured: (firebaseConfigured) =>
      set((s) => ({
        firebaseConfigured,
        syncStatus: !firebaseConfigured ? 'NOT_CONFIGURED' : s.syncStatus === 'NOT_CONFIGURED' ? 'LOCAL_ONLY' : s.syncStatus,
      })),

    setAuthUser: (authUser) => set({ authUser, authError: null }),
    setAuthLoading: (authLoading) => set({ authLoading }),
    setAuthError: (authError) => set({ authError }),
    setOnline: (isOnline) => set({ isOnline }),

    setSyncState: (patch) => {
      set(patch);
      const next = get();
      writeJson(STORAGE_KEYS.CLOUD_SYNC_STATE, {
        syncStatus: next.syncStatus,
        lastSuccessfulSyncAt: next.lastSuccessfulSyncAt,
      });
    },

    enqueueWrite: (input) => {
      const now = Date.now();
      const existingIdx = get().queue.findIndex(
        (q) => q.collection === input.collection && q.docId === input.docId && q.userId === input.userId,
      );

      const entry: CloudSyncQueueItem = {
        id:
          existingIdx >= 0
            ? get().queue[existingIdx].id
            : `sync_${input.collection}_${input.docId}_${now}`,
        collection: input.collection,
        docId: input.docId,
        userId: input.userId,
        payload: input.payload,
        createdAt: existingIdx >= 0 ? get().queue[existingIdx].createdAt : now,
        updatedAt: now,
        localUpdatedAt: input.localUpdatedAt,
        syncStatus: 'PENDING_SYNC',
        schemaVersion: input.schemaVersion,
        retryCount: 0,
        nextRetryAt: now,
      };

      const nextQueue = [...get().queue];
      if (existingIdx >= 0) {
        nextQueue[existingIdx] = entry;
      } else {
        nextQueue.push(entry);
      }

      writeJson(STORAGE_KEYS.CLOUD_SYNC_QUEUE, nextQueue);
      set({
        queue: nextQueue,
        syncStatus: get().firebaseConfigured ? 'PENDING_SYNC' : 'NOT_CONFIGURED',
      });
      return entry;
    },

    markItemStatus: (id, status, options) => {
      const nextQueue = get().queue.map((item) =>
        item.id === id
          ? {
              ...item,
              syncStatus: status,
              updatedAt: Date.now(),
              retryCount: options?.incrementRetry ? item.retryCount + 1 : item.retryCount,
              nextRetryAt: options?.nextRetryAt ?? item.nextRetryAt,
              lastError: options?.error,
            }
          : item,
      );
      writeJson(STORAGE_KEYS.CLOUD_SYNC_QUEUE, nextQueue);
      set({ queue: nextQueue });
    },

    removeQueueItem: (id) => {
      const nextQueue = get().queue.filter((q) => q.id !== id);
      writeJson(STORAGE_KEYS.CLOUD_SYNC_QUEUE, nextQueue);
      set({ queue: nextQueue });
    },

    clearQueue: () => {
      writeJson(STORAGE_KEYS.CLOUD_SYNC_QUEUE, []);
      set({ queue: [] });
    },

    setConsent: (key, value) => {
      const next = { ...get().consent, [key]: value };
      writeJson(STORAGE_KEYS.CLOUD_PRIVACY_CONSENT, next);
      set({ consent: next });
    },

    resetConsent: () => {
      writeJson(STORAGE_KEYS.CLOUD_PRIVACY_CONSENT, DEFAULT_CLOUD_PRIVACY_CONSENT);
      set({ consent: { ...DEFAULT_CLOUD_PRIVACY_CONSENT } });
    },
  };
});
