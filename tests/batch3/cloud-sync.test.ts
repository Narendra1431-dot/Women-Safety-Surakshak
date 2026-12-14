import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  cloudSyncService,
  computeExponentialBackoffMs,
  resolvePreferenceConflict,
} from '@/services/cloud/cloud-sync.service';
import { resolveFirebaseConfig } from '@/services/cloud/firebase.service';
import { useCloudSyncStore } from '@/stores/cloud-sync.store';
import { createApiRouter } from '../../server';

describe('Bug 10 — Firebase Config, Offline Sync Queue & Backend Auth', () => {
  beforeEach(() => {
    localStorage.clear();
    cloudSyncService.init();
    useCloudSyncStore.getState().clearQueue();
    useCloudSyncStore.getState().resetConsent();
    useCloudSyncStore.getState().setAuthUser(null);
    useCloudSyncStore.getState().setOnline(true);
  });

  it('resolves Firebase config from firebase-applet-config.json without exposing secrets', () => {
    const cfg = resolveFirebaseConfig();
    expect(cfg).not.toBeNull();
    expect(cfg?.projectId).toBe('encoded-botany-q8spf');
  });

  it('defaults all sensitive cloud privacy consent flags to OFF and blocks unconsented writes', () => {
    useCloudSyncStore.getState().setAuthUser({
      uid: 'uid_1',
      email: 'user@example.com',
      displayName: 'User',
    });

    const blocked = cloudSyncService.enqueueIfConsented('emergency_contacts', 'c1', {
      name: 'Mom',
      phone: '9876543210',
    });
    expect(blocked).toBeNull();
    expect(useCloudSyncStore.getState().queue).toHaveLength(0);

    useCloudSyncStore.getState().setConsent('emergencyContacts', true);
    const allowed = cloudSyncService.enqueueIfConsented('emergency_contacts', 'c1', {
      name: 'Mom',
      phone: '9876543210',
    });
    expect(allowed).not.toBeNull();
    expect(useCloudSyncStore.getState().queue).toHaveLength(1);
  });

  it('deduplicates repeated writes to the same collection+docId in the local queue', () => {
    useCloudSyncStore.getState().setAuthUser({ uid: 'uid_1', email: null, displayName: null });
    useCloudSyncStore.getState().setConsent('safetySettings', true);

    cloudSyncService.enqueueIfConsented('user_settings', 'uid_1', { sosEnabled: true });
    cloudSyncService.enqueueIfConsented('user_settings', 'uid_1', { sosEnabled: false });

    const q = useCloudSyncStore.getState().queue;
    expect(q).toHaveLength(1);
    expect(q[0].payload.sosEnabled).toBe(false);
  });

  it('never lets stale cloud preferences overwrite newer local safety settings', () => {
    const newerLocal = { sosEnabled: false, localUpdatedAt: 2000 };
    const staleCloud = { sosEnabled: true, localUpdatedAt: 1000 };
    const resolved = resolvePreferenceConflict({ local: newerLocal, cloud: staleCloud });
    expect(resolved.winner).toBe('local');
    expect(resolved.record.sosEnabled).toBe(false);
  });

  it('computes capped exponential backoff and preserves local queue when offline', async () => {
    expect(computeExponentialBackoffMs(0)).toBe(1000);
    expect(computeExponentialBackoffMs(3)).toBe(8000);
    expect(computeExponentialBackoffMs(20)).toBe(300_000);

    useCloudSyncStore.getState().setFirebaseConfigured(true);
    useCloudSyncStore.getState().setAuthUser({ uid: 'uid_1', email: null, displayName: null });
    useCloudSyncStore.getState().setConsent('safetyAlerts', true);
    cloudSyncService.enqueueIfConsented('safety_alerts', 'a1', { type: 'sos' });
    useCloudSyncStore.getState().setOnline(false);

    const res = await cloudSyncService.flushQueue();
    expect(res.skippedOffline).toBe(true);
    expect(useCloudSyncStore.getState().queue).toHaveLength(1);
  });

  it('blocks Firebase Storage recording upload without authentication and explicit audioRecordingBackup consent', async () => {
    const noAuth = await cloudSyncService.uploadRecordingWithConsent('rec_1', 'rec_1.webm', 'audio/webm');
    expect(noAuth.uploaded).toBe(false);
    expect(noAuth.error).toContain('Sign in required');

    useCloudSyncStore.getState().setAuthUser({ uid: 'uid_1', email: 'a@b.com', displayName: 'A' });
    const noConsent = await cloudSyncService.uploadRecordingWithConsent('rec_1', 'rec_1.webm', 'audio/webm');
    expect(noConsent.uploaded).toBe(false);
    expect(noConsent.error).toContain('consent is disabled');
  });
});

describe('Bug 10 — Express Backend Firebase Bearer Token Verification', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use(
      '/api',
      createApiRouter({
        tokenVerifier: {
          verifyIdToken: async (token: string) => {
            if (token === 'valid-firebase-token') {
              return { uid: 'verified_uid_123' };
            }
            throw new Error('Token expired or invalid');
          },
        },
      }),
    );
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}/api`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('rejects invalid Bearer tokens and accepts verified Firebase ID tokens', async () => {
    const badRes = await fetch(`${baseUrl}/sos/events`, {
      headers: { Authorization: 'Bearer forged-token' },
    });
    expect(badRes.status).toBe(401);

    const goodRes = await fetch(`${baseUrl}/sos/events`, {
      headers: { Authorization: 'Bearer valid-firebase-token' },
    });
    expect(goodRes.status).toBe(200);
  });
});
