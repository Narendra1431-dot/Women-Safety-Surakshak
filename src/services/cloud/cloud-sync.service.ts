import { doc, getDoc, setDoc } from 'firebase/firestore';
import { ref as storageRef, uploadBytesResumable, type UploadTask } from 'firebase/storage';
import { firebaseService } from '@/services/cloud/firebase.service';
import { getAudioBlob } from '@/services/recording/recording.service';
import {
  useCloudSyncStore,
  type CloudSyncQueueItem,
  type SyncCollectionName,
} from '@/stores/cloud-sync.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useUserStore } from '@/stores/user.store';
import { useVoiceNotificationStore } from '@/stores/voice-notification.store';

export interface ConflictResolutionInput<T extends { localUpdatedAt?: number; updatedAt?: number }> {
  local: T;
  cloud: T | null;
}

/**
 * Newer local safety settings always win over stale cloud copies.
 */
export function resolvePreferenceConflict<T extends { localUpdatedAt?: number; updatedAt?: number }>(
  input: ConflictResolutionInput<T>,
): { winner: 'local' | 'cloud'; record: T } {
  if (!input.cloud) return { winner: 'local', record: input.local };
  const localTs = input.local.localUpdatedAt ?? input.local.updatedAt ?? 0;
  const cloudTs = input.cloud.localUpdatedAt ?? input.cloud.updatedAt ?? 0;
  if (localTs >= cloudTs) {
    return { winner: 'local', record: input.local };
  }
  return { winner: 'cloud', record: input.cloud };
}

export function computeExponentialBackoffMs(retryCount: number): number {
  return Math.min(300_000, 1000 * Math.pow(2, Math.max(0, retryCount)));
}

class CloudSyncService {
  private networkAttached = false;
  private syncingInProgress = false;
  private activeUploadTasks = new Map<string, UploadTask>();

  init(): void {
    firebaseService.initialize();
    this.attachNetworkListeners();
  }

  private attachNetworkListeners(): void {
    if (this.networkAttached || typeof window === 'undefined') return;
    this.networkAttached = true;

    window.addEventListener('online', () => {
      useCloudSyncStore.getState().setOnline(true);
      void this.flushQueue();
    });

    window.addEventListener('offline', () => {
      useCloudSyncStore.getState().setOnline(false);
    });
  }

  enqueueIfConsented(
    collection: SyncCollectionName,
    docId: string,
    payload: Record<string, unknown>,
    schemaVersion = 2,
  ): CloudSyncQueueItem | null {
    const store = useCloudSyncStore.getState();
    const uid = store.authUser?.uid;
    if (!uid) return null;

    // Enforce explicit privacy consent per category
    if (collection === 'user_settings' && !store.consent.safetySettings) return null;
    if (collection === 'emergency_contacts' && !store.consent.emergencyContacts) return null;
    if (collection === 'journey_sessions' && !store.consent.journeySummaries) return null;
    if (collection === 'safety_alerts' && !store.consent.safetyAlerts) return null;
    if (collection === 'recordings' && !store.consent.audioRecordingBackup) return null;

    return store.enqueueWrite({
      collection,
      docId,
      userId: uid,
      payload,
      localUpdatedAt: Date.now(),
      schemaVersion,
    });
  }

  stageConsentedLocalData(): number {
    const store = useCloudSyncStore.getState();
    const uid = store.authUser?.uid;
    if (!uid) return 0;

    let count = 0;
    if (store.consent.safetySettings) {
      const safetySettings = useSafetySettingsStore.getState();
      const voice = useVoiceNotificationStore.getState();
      if (
        this.enqueueIfConsented('user_settings', uid, {
          safetySettings: {
            sosEnabled: safetySettings.sosEnabled,
            sosActivationGesture: safetySettings.sosActivationGesture,
            defaultJourneyDurationMinutes: safetySettings.defaultJourneyDurationMinutes,
            stationaryAlertMinutes: safetySettings.stationaryAlertMinutes,
            nearbyHelpRadiusMeters: safetySettings.nearbyHelpRadiusMeters,
          },
          voiceSettings: {
            enabled: voice.enabled,
            muted: voice.muted,
            language: voice.language,
            speechRate: voice.speechRate,
          },
        })
      ) {
        count += 1;
      }
    }

    if (store.consent.emergencyContacts) {
      const contacts = useUserStore
        .getState()
        .emergencyContacts.filter((c) => !c.isPredefined);
      for (const c of contacts) {
        if (
          this.enqueueIfConsented('emergency_contacts', c.id, {
            id: c.id,
            name: c.name,
            phone: c.phone,
            relationship: c.relationship,
            isPrimary: Boolean(c.isPrimary),
          })
        ) {
          count += 1;
        }
      }
    }

    if (store.consent.safetyAlerts) {
      const smsAlerts = useSafetyStore.getState().smsHistory.slice(0, 20);
      for (const alert of smsAlerts) {
        if (
          this.enqueueIfConsented('safety_alerts', alert.id, {
            id: alert.id,
            type: alert.type,
            timestamp: alert.timestamp,
            status: alert.status ?? 'unknown',
          })
        ) {
          count += 1;
        }
      }
    }

    return count;
  }

  async flushQueue(options?: { forceRetryFailed?: boolean }): Promise<{
    synced: number;
    failed: number;
    skippedOffline: boolean;
  }> {
    if (this.syncingInProgress) {
      return { synced: 0, failed: 0, skippedOffline: false };
    }

    const store = useCloudSyncStore.getState();
    if (!store.firebaseConfigured || !firebaseService.isConfigured()) {
      store.setSyncState({ syncStatus: 'NOT_CONFIGURED' });
      return { synced: 0, failed: 0, skippedOffline: false };
    }

    if (!store.authUser) {
      store.setSyncState({
        syncStatus: 'LOCAL_ONLY',
        lastError: 'Sign in required for cloud synchronization.',
      });
      return { synced: 0, failed: 0, skippedOffline: false };
    }

    if (!store.isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      store.setSyncState({
        syncStatus: store.queue.length > 0 ? 'PENDING_SYNC' : 'LOCAL_ONLY',
        lastError: 'Waiting for Internet connection.',
      });
      return { synced: 0, failed: 0, skippedOffline: true };
    }

    const db = firebaseService.getFirestoreInstance();
    if (!db) {
      store.setSyncState({ syncStatus: 'NOT_CONFIGURED' });
      return { synced: 0, failed: 0, skippedOffline: false };
    }

    this.syncingInProgress = true;
    store.setSyncState({ syncStatus: 'SYNCING', lastError: null });

    let synced = 0;
    let failed = 0;
    const now = Date.now();

    try {
      const snapshot = [...useCloudSyncStore.getState().queue];
      for (const item of snapshot) {
        if (item.userId !== store.authUser.uid) continue;
        if (!options?.forceRetryFailed && item.nextRetryAt > now) continue;

        try {
          const ref =
            item.collection === 'user_settings' || item.collection === 'users'
              ? doc(db, item.collection, item.userId)
              : doc(db, item.collection, item.userId, 'items', item.docId);

          if (item.collection === 'user_settings') {
            const existing = await getDoc(ref);
            const cloudData = existing.exists()
              ? (existing.data() as { localUpdatedAt?: number; updatedAt?: number })
              : null;
            const resolved = resolvePreferenceConflict({
              local: { ...item.payload, localUpdatedAt: item.localUpdatedAt, updatedAt: item.updatedAt },
              cloud: cloudData,
            });
            if (resolved.winner === 'cloud') {
              useCloudSyncStore.getState().removeQueueItem(item.id);
              synced += 1;
              continue;
            }
          }

          await setDoc(
            ref,
            {
              ...item.payload,
              id: item.docId,
              userId: item.userId,
              createdAt: item.createdAt,
              updatedAt: Date.now(),
              localUpdatedAt: item.localUpdatedAt,
              schemaVersion: item.schemaVersion,
            },
            { merge: true },
          );
          useCloudSyncStore.getState().removeQueueItem(item.id);
          synced += 1;
        } catch (err) {
          failed += 1;
          const msg = err instanceof Error ? err.message : 'Cloud write failed';
          const backoff = computeExponentialBackoffMs(item.retryCount);
          useCloudSyncStore.getState().markItemStatus(item.id, 'FAILED', {
            error: msg,
            incrementRetry: true,
            nextRetryAt: Date.now() + backoff,
          });
        }
      }

      const remaining = useCloudSyncStore.getState().queue.length;
      if (failed > 0) {
        store.setSyncState({
          syncStatus: 'FAILED',
          lastError: 'Synchronization failed. Your local data is safe.',
        });
      } else if (remaining === 0) {
        store.setSyncState({
          syncStatus: 'SYNCED',
          lastSuccessfulSyncAt: Date.now(),
          lastError: null,
        });
      } else {
        store.setSyncState({ syncStatus: 'PENDING_SYNC' });
      }
    } finally {
      this.syncingInProgress = false;
    }

    return { synced, failed, skippedOffline: false };
  }

  async uploadRecordingWithConsent(
    recordingId: string,
    filename: string,
    mimeType: string,
    onProgress?: (percent: number) => void,
  ): Promise<{ uploaded: boolean; cloudPath?: string; error?: string }> {
    const store = useCloudSyncStore.getState();
    const uid = store.authUser?.uid;
    if (!store.firebaseConfigured || !firebaseService.isConfigured()) {
      return { uploaded: false, error: 'Firebase is NOT CONFIGURED.' };
    }
    if (!uid) {
      return { uploaded: false, error: 'Sign in required before uploading recordings.' };
    }
    if (!store.consent.audioRecordingBackup) {
      return { uploaded: false, error: 'Audio recording cloud backup consent is disabled.' };
    }
    const storage = firebaseService.getStorageInstance();
    if (!storage) {
      return { uploaded: false, error: 'Firebase Storage is unavailable.' };
    }
    const blob = await getAudioBlob(recordingId);
    if (!blob) {
      return { uploaded: false, error: 'Local audio file not found in vault.' };
    }

    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const cloudPath = `recordings/${uid}/${safeName}`;
    const fileRef = storageRef(storage, cloudPath);

    return new Promise((resolve) => {
      const task = uploadBytesResumable(fileRef, blob, { contentType: mimeType || 'audio/webm' });
      this.activeUploadTasks.set(recordingId, task);
      task.on(
        'state_changed',
        (snap) => {
          if (snap.totalBytes > 0) {
            onProgress?.(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => {
          this.activeUploadTasks.delete(recordingId);
          resolve({ uploaded: false, error: err.message || 'Upload failed or cancelled.' });
        },
        () => {
          this.activeUploadTasks.delete(recordingId);
          onProgress?.(100);
          resolve({ uploaded: true, cloudPath });
        },
      );
    });
  }

  cancelRecordingUpload(recordingId: string): boolean {
    const task = this.activeUploadTasks.get(recordingId);
    if (!task) return false;
    const cancelled = task.cancel();
    this.activeUploadTasks.delete(recordingId);
    return cancelled;
  }
}

export const cloudSyncService = new CloudSyncService();
