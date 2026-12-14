// @vitest-environment node
import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiRouter } from '../../server';

describe('Phase 2 — Express API (/api/checkin/sessions & /api/checkin/escalations)', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/api', createApiRouter());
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

  it('validates and enforces ownership on check-in sessions', async () => {
    const unauth = await fetch(`${baseUrl}/checkin/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(unauth.status).toBe(401);

    const invalid = await fetch(`${baseUrl}/checkin/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify({ id: 'chk_1', intervalMinutes: 0 }),
    });
    expect(invalid.status).toBe(400);

    const created = await fetch(`${baseUrl}/checkin/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify({
        id: 'chk_test_1',
        intervalMinutes: 15,
        stationaryDetectionEnabled: true,
        autoEscalateConsent: true,
        consentAcceptedAt: Date.now(),
        locationSharingEnabled: true,
        state: 'monitoring',
        startedAt: Date.now(),
      }),
    });
    expect(created.status).toBe(201);

    const bobPatch = await fetch(`${baseUrl}/checkin/sessions/chk_test_1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_bob' },
      body: JSON.stringify({ state: 'cancelled' }),
    });
    expect(bobPatch.status).toBe(403);

    const alicePatch = await fetch(`${baseUrl}/checkin/sessions/chk_test_1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify({ state: 'safe' }),
    });
    expect(alicePatch.status).toBe(200);
  });

  it('deduplicates replayed escalation requests and enforces ownership', async () => {
    const payload = {
      id: 'esc_test_1',
      sessionId: 'chk_test_1',
      timestamp: Date.now(),
      triggerReason: 'missed_checkin_auto_escalation',
      status: 'handoff_opened',
      recipientCount: 2,
      locationShared: true,
    };

    const first = await fetch(`${baseUrl}/checkin/escalations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify(payload),
    });
    expect(first.status).toBe(201);

    const replay = await fetch(`${baseUrl}/checkin/escalations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify(payload),
    });
    expect(replay.status).toBe(200);
    const replayBody = (await replay.json()) as { deduplicated: boolean };
    expect(replayBody.deduplicated).toBe(true);

    const bobList = (await (
      await fetch(`${baseUrl}/checkin/escalations`, { headers: { 'x-user-id': 'u_bob' } })
    ).json()) as { escalations: unknown[] };
    expect(bobList.escalations).toHaveLength(0);
  });
});
