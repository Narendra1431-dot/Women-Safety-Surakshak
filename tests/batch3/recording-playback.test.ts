import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordingService } from '@/services/recording/recording.service';
import { useSafetyStore } from '@/stores/safety.store';

describe('Bug 7 — Secure Recording Storage & Playback', () => {
  beforeEach(async () => {
    localStorage.clear();
    useSafetyStore.setState({ recordings: [] });
    await recordingService.stop();
    vi.restoreAllMocks();
  });

  it('stores recording metadata without persisting ephemeral blob: URLs to localStorage', () => {
    const rec = useSafetyStore.getState().addRecording({
      id: 'rec_test_1',
      filename: 'rec_test_1.webm',
      durationSeconds: 18,
      sizeBytes: 32000,
      mimeType: 'audio/webm',
      note: 'Evening walk',
      audioUrl: 'blob:http://localhost:3000/fake-blob-id',
      storageBackend: 'indexeddb',
      protectionStatus: 'standard',
      uploadStatus: 'local_only',
      consentStatus: 'granted',
    });

    expect(rec.id).toBe('rec_test_1');
    const savedRaw = localStorage.getItem('womensafety_evidence_recording_history');
    expect(savedRaw).toBeTruthy();
    const parsed = JSON.parse(savedRaw!) as Array<{ audioUrl?: string }>;
    expect(parsed[0].audioUrl).toBeUndefined();
  });

  it('prevents ordinary deletion of protected evidence until unprotected', async () => {
    const rec = useSafetyStore.getState().addRecording({
      id: 'rec_protected',
      durationSeconds: 30,
      sizeBytes: 64000,
      mimeType: 'audio/mp4',
      note: 'Important evidence',
      protectionStatus: 'protected_evidence',
    });

    const blocked = await recordingService.deleteRecording(rec);
    expect(blocked).toEqual({ deleted: false, reason: 'protected_evidence' });
    expect(useSafetyStore.getState().recordings).toHaveLength(1);

    useSafetyStore.getState().toggleRecordingProtection(rec.id);
    const updated = useSafetyStore.getState().recordings[0];
    expect(updated.protectionStatus).toBe('standard');

    const allowed = await recordingService.deleteRecording(updated);
    expect(allowed).toEqual({ deleted: true });
    expect(useSafetyStore.getState().recordings).toHaveLength(0);
  });

  it('reports file_missing honestly when neither audioUrl nor IndexedDB blob exists', async () => {
    const rec = useSafetyStore.getState().addRecording({
      id: 'rec_missing',
      durationSeconds: 12,
      sizeBytes: 16000,
      mimeType: 'audio/webm',
      note: 'Missing file test',
    });

    await recordingService.play(rec);
    const snap = recordingService.getState();
    expect(snap.activeRecordingId).toBe('rec_missing');
    expect(snap.status).toBe('file_missing');
    expect(snap.error).toContain('missing');
  });

  it('supports play, pause, resume, seek, and stops previous recording on switch', async () => {
    const playMock = vi.fn().mockResolvedValue(undefined);
    const pauseMock = vi.fn();

    class FakeAudio {
      src: string;
      duration = 45;
      currentTime = 0;
      onloadedmetadata: (() => void) | null = null;
      ontimeupdate: (() => void) | null = null;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(src: string) {
        this.src = src;
      }
      play = playMock;
      pause = pauseMock;
    }

    vi.stubGlobal('Audio', FakeAudio);

    const rec1 = useSafetyStore.getState().addRecording({
      id: 'rec_1',
      durationSeconds: 45,
      sizeBytes: 40000,
      mimeType: 'audio/webm',
      note: 'Clip 1',
      audioUrl: 'https://localhost/clip1.webm',
    });
    const rec2 = useSafetyStore.getState().addRecording({
      id: 'rec_2',
      durationSeconds: 20,
      sizeBytes: 20000,
      mimeType: 'audio/webm',
      note: 'Clip 2',
      audioUrl: 'https://localhost/clip2.webm',
    });

    await recordingService.play(rec1);
    expect(recordingService.getState().status).toBe('playing');
    expect(recordingService.getState().activeRecordingId).toBe('rec_1');

    await recordingService.seek(15);
    expect(recordingService.getState().positionSeconds).toBe(15);

    await recordingService.pause();
    expect(recordingService.getState().status).toBe('paused');

    await recordingService.resume();
    expect(recordingService.getState().status).toBe('playing');

    await recordingService.play(rec2);
    expect(pauseMock).toHaveBeenCalled();
    expect(recordingService.getState().activeRecordingId).toBe('rec_2');

    recordingService.setPlaybackPolicy('stop_on_leave');
    await recordingService.handleScreenLeave();
    expect(recordingService.getState().status).toBe('idle');
    expect(recordingService.getState().activeRecordingId).toBeNull();
  });
});
