// @vitest-environment node
import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiRouter } from '../../server';

describe('Phase 1 — Express API (/api/sos/events & /api/incidents)', () => {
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

  it('returns health status and security headers', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it('requires x-user-id and deduplicates SOS events', async () => {
    const unauth = await fetch(`${baseUrl}/sos/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(unauth.status).toBe(401);

    const payload = {
      id: 'sos_test_1',
      timestamp: Date.now(),
      triggerMethod: 'button',
      status: 'dispatched',
      locationUrl: 'https://maps.google.com/?q=17.38,78.48',
      gpsStatus: 'active',
      recipientCount: 1,
      smsStatus: 'handoff_opened',
    };

    const first = await fetch(`${baseUrl}/sos/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify(payload),
    });
    expect(first.status).toBe(201);

    const duplicate = await fetch(`${baseUrl}/sos/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify(payload),
    });
    expect(duplicate.status).toBe(200);
    const dupBody = (await duplicate.json()) as { deduplicated: boolean };
    expect(dupBody.deduplicated).toBe(true);
  });

  it('enforces ownership on /api/incidents CRUD', async () => {
    const incident = {
      id: 'inc_test_1',
      incidentCode: 'SRK-INC-20261214-ABCD',
      reportedBy: 'u_alice',
      title: 'Unlit subway entrance',
      description: 'The subway underpass lights have been out for three days.',
      category: 'poorly_lit',
      latitude: 17.385,
      longitude: 78.4867,
      locationLabel: '17.3850, 78.4867',
      isAnonymous: false,
      createdAt: Date.now(),
    };

    // Mismatched user rejected
    const forbiddenCreate = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_bob' },
      body: JSON.stringify(incident),
    });
    expect(forbiddenCreate.status).toBe(403);

    // Owner create succeeds
    const created = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify(incident),
    });
    expect(created.status).toBe(201);

    // Bob cannot see Alice's incident or patch/delete it
    const bobList = (await (
      await fetch(`${baseUrl}/incidents`, { headers: { 'x-user-id': 'u_bob' } })
    ).json()) as { incidents: unknown[] };
    expect(bobList.incidents).toHaveLength(0);

    const bobPatch = await fetch(`${baseUrl}/incidents/inc_test_1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_bob' },
      body: JSON.stringify({ title: 'Hacked title' }),
    });
    expect(bobPatch.status).toBe(403);

    // Owner patch & delete succeed
    const alicePatch = await fetch(`${baseUrl}/incidents/inc_test_1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'u_alice' },
      body: JSON.stringify({ title: 'Unlit subway entrance (verified)' }),
    });
    expect(alicePatch.status).toBe(200);

    const aliceDelete = await fetch(`${baseUrl}/incidents/inc_test_1`, {
      method: 'DELETE',
      headers: { 'x-user-id': 'u_alice' },
    });
    expect(aliceDelete.status).toBe(200);
  });

  it('rejects invalid GPS coordinates on /api/nearby-help with LOCATION_INVALID', async () => {
    const res = await fetch(`${baseUrl}/nearby-help?lat=invalid&lng=78.486`);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { code: string; error: string };
    expect(body.code).toBe('LOCATION_INVALID');
  });
});
