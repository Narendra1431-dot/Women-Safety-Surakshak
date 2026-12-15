import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { voiceNotificationService } from '@/services/notifications/voice-notification.service';
import { useSafetyStore } from '@/stores/safety.store';
import type { EvidenceRecordingRecord } from '@/types/emergency.types';

const IDB_NAME = 'surakshak_audio_vault';
const IDB_STORE = 'blobs';
const IDB_VERSION = 1;

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error' | 'file_missing';

export interface PlaybackStateSnapshot {
  activeRecordingId: string | null;
  status: PlaybackStatus;
  positionSeconds: number;
  durationSeconds: number;
  error?: string;
}

export type PlaybackPolicy = 'stop_on_leave' | 'continue';

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveAudioBlob(recordingId: string, blob: Blob): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, recordingId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getAudioBlob(recordingId: string): Promise<Blob | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(recordingId);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteAudioBlob(recordingId: string): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(recordingId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

class RecordingService {
  private audioEl: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private progressTimer: number | null = null;
  private listeners = new Set<(state: PlaybackStateSnapshot) => void>();
  private state: PlaybackStateSnapshot = {
    activeRecordingId: null,
    status: 'idle',
    positionSeconds: 0,
    durationSeconds: 0,
  };
  private playbackPolicy: PlaybackPolicy = 'stop_on_leave';

  getState(): PlaybackStateSnapshot {
    return { ...this.state };
  }

  setPlaybackPolicy(policy: PlaybackPolicy): void {
    this.playbackPolicy = policy;
  }

  getPlaybackPolicy(): PlaybackPolicy {
    return this.playbackPolicy;
  }

  subscribe(listener: (state: PlaybackStateSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<PlaybackStateSnapshot>): void {
    this.state = { ...this.state, ...patch };
    const snap = this.getState();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private clearTimer(): void {
    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private revokeObjectUrl(): void {
    if (this.activeObjectUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  async checkMicrophonePermission(): Promise<'granted' | 'denied' | 'prompt' | 'unavailable'> {
    if (isAndroidNativeApp()) {
      try {
        const status = await SurakshakNative.getPermissionStatus();
        return status.microphone ? 'granted' : 'denied';
      } catch {
        return 'unavailable';
      }
    }
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
          return res.state;
        }
      } catch {
        // Safari/jsdom fallback
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
      return 'prompt';
    }
    return 'unavailable';
  }

  async requestMicrophonePermission(): Promise<boolean> {
    if (isAndroidNativeApp()) {
      try {
        const res = await SurakshakNative.requestMicrophonePermission();
        return res.granted;
      } catch {
        return false;
      }
    }
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  async play(rec: EvidenceRecordingRecord): Promise<void> {
    // Stop any previous playback before starting another
    if (this.state.activeRecordingId && this.state.activeRecordingId !== rec.id) {
      await this.stop();
    }

    this.emit({
      activeRecordingId: rec.id,
      status: 'loading',
      positionSeconds: 0,
      durationSeconds: rec.durationSeconds,
      error: undefined,
    });

    if (isAndroidNativeApp() && rec.localPath) {
      try {
        const res = await SurakshakNative.playAudioFile({ localPath: rec.localPath, positionMs: 0 });
        if (!res.playing) {
          this.emit({
            status: res.error === 'file_not_found' ? 'file_missing' : 'error',
            error:
              res.error === 'file_not_found'
                ? 'Audio file is missing from private storage.'
                : res.error ?? 'Unable to play recording.',
          });
          return;
        }
        const durationSec = res.durationMs ? Math.max(1, Math.round(res.durationMs / 1000)) : rec.durationSeconds;
        this.emit({ status: 'playing', durationSeconds: durationSec });
        this.clearTimer();
        this.progressTimer = window.setInterval(async () => {
          try {
            const nativeState = await SurakshakNative.getAudioPlaybackState();
            const pos = Math.round(nativeState.positionMs / 1000);
            if (!nativeState.isPlaying && this.state.status === 'playing') {
              this.clearTimer();
              this.emit({ status: 'idle', positionSeconds: 0 });
            } else {
              this.emit({ positionSeconds: pos });
            }
          } catch {
            // ignore poll error
          }
        }, 500);
        return;
      } catch (err) {
        this.emit({
          status: 'error',
          error: err instanceof Error ? err.message : 'Native playback failed',
        });
        return;
      }
    }

    // Web / IndexedDB playback path
    let srcUrl = rec.audioUrl;
    if (!srcUrl) {
      const blob = await getAudioBlob(rec.id);
      if (blob && typeof URL !== 'undefined' && URL.createObjectURL) {
        this.revokeObjectUrl();
        srcUrl = URL.createObjectURL(blob);
        this.activeObjectUrl = srcUrl;
      }
    }

    if (!srcUrl) {
      this.emit({
        status: 'file_missing',
        error: 'Audio file is missing or was cleared from local storage.',
      });
      return;
    }

    try {
      if (typeof Audio === 'undefined') {
        this.emit({ status: 'error', error: 'Audio playback is not supported in this environment.' });
        return;
      }
      const audio = new Audio(srcUrl);
      this.audioEl = audio;
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          this.emit({ durationSeconds: Math.round(audio.duration) });
        }
      };
      audio.ontimeupdate = () => {
        this.emit({ positionSeconds: Math.floor(audio.currentTime) });
      };
      audio.onended = () => {
        this.emit({ status: 'idle', positionSeconds: 0 });
      };
      audio.onerror = () => {
        this.emit({ status: 'error', error: 'Failed to decode audio recording.' });
      };
      await audio.play();
      this.emit({ status: 'playing' });
    } catch (err) {
      this.emit({
        status: 'error',
        error: err instanceof Error ? err.message : 'Unable to start audio playback.',
      });
    }
  }

  async pause(): Promise<void> {
    if (this.state.status !== 'playing') return;
    if (isAndroidNativeApp()) {
      await SurakshakNative.pauseAudioPlayback();
    } else if (this.audioEl) {
      this.audioEl.pause();
    }
    this.emit({ status: 'paused' });
  }

  async resume(): Promise<void> {
    if (this.state.status !== 'paused') return;
    if (isAndroidNativeApp()) {
      await SurakshakNative.resumeAudioPlayback();
    } else if (this.audioEl) {
      await this.audioEl.play();
    }
    this.emit({ status: 'playing' });
  }

  async seek(positionSeconds: number): Promise<void> {
    const clamped = Math.max(0, Math.min(this.state.durationSeconds || 0, positionSeconds));
    if (isAndroidNativeApp()) {
      await SurakshakNative.seekAudioPlayback({ positionMs: clamped * 1000 });
    } else if (this.audioEl) {
      this.audioEl.currentTime = clamped;
    }
    this.emit({ positionSeconds: clamped });
  }

  async stop(): Promise<void> {
    this.clearTimer();
    if (isAndroidNativeApp()) {
      try {
        await SurakshakNative.stopAudioPlayback();
      } catch {
        // ignore
      }
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch {
        // ignore
      }
      this.audioEl = null;
    }
    this.revokeObjectUrl();
    this.emit({
      activeRecordingId: null,
      status: 'idle',
      positionSeconds: 0,
      durationSeconds: 0,
      error: undefined,
    });
  }

  async handleScreenLeave(): Promise<void> {
    if (this.playbackPolicy === 'stop_on_leave') {
      await this.stop();
    }
  }

  async deleteRecording(
    rec: EvidenceRecordingRecord,
    force = false,
  ): Promise<{ deleted: boolean; reason?: string }> {
    const res = useSafetyStore.getState().deleteRecording(rec.id, force);
    if (!res.deleted) return res;

    if (this.state.activeRecordingId === rec.id) {
      await this.stop();
    }
    if (isAndroidNativeApp() && rec.localPath) {
      try {
        await SurakshakNative.deleteAudioFile({ localPath: rec.localPath });
      } catch {
        // ignore file cleanup failure
      }
    }
    await deleteAudioBlob(rec.id);
    return { deleted: true };
  }

  notifyRecordingStarted(): void {
    // Silent recording start - no TTS announcement or beep
    // voiceNotificationService.announceEvent('recording_started', {
    //   dedupeKey: `rec_start_${Math.floor(Date.now() / 5_000)}`,
    //   category: 'recording',
    //   priority: 'normal',
    // });
  }

  notifyRecordingStopped(): void {
    // Silent recording stop - no TTS announcement or beep
    // voiceNotificationService.announceEvent('recording_stopped', {
    //   dedupeKey: `rec_stop_${Math.floor(Date.now() / 5_000)}`,
    //   category: 'recording',
    //   priority: 'normal',
    // });
  }
}

export const recordingService = new RecordingService();
