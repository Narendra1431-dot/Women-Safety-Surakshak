import http from 'node:http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  approximateAreaFromCoords,
  createCommunityBackendState,
  createCommunityRouter,
} from '@/services/community/community-backend';
import {
  clearNearbyHelpCache,
  fetchRealNearbyHelpPlaces,
  getCachedNearbyHelpPlaces,
} from '@/services/location.service';
import {
  executePrimarySecondaryCallPolicy,
  resolveOrderedSosContacts,
} from '@/services/sos/contact-automation.service';
import type { EmergencyContact } from '@/types/user.types';

describe('Safety Workflow Integration — <5s Nearby Help, Primary/Secondary SOS, Live Community Feed', () => {
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    const state = createCommunityBackendState();
    app.use(
      '/api/community',
      createCommunityRouter(async (req, res) => {
        const uid = req.header('x-user-id');
        if (!uid) {
          res.status(401).json({ error: 'Unauthorized' });
          return null;
        }
        return uid;
      }, state),
    );
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}/api/community`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    localStorage.clear();
    clearNearbyHelpCache();
  });

  it('Module 1: Nearby Help returns persistent cache immediately (<50ms) and fetches within 5s', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/nearby-help')) {
        return new Response(
          JSON.stringify({
            places: [
              {
                id: 'p1',
                name: 'City Police Station',
                address: 'Main Road',
                latitude: 17.3855,
                longitude: 78.4865,
                isOpen: null,
                distanceKm: 0.25,
                category: 'police',
                source: 'openstreetmap',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', mockFetch);

    const t0 = Date.now();
    const fresh = await fetchRealNearbyHelpPlaces(17.385, 78.486, undefined, 10000);
    const elapsed = Date.now() - t0;
    expect(elapsed).toBeLessThan(5000);
    expect(fresh).toHaveLength(1);

    const tCache0 = Date.now();
    const cached = getCachedNearbyHelpPlaces(17.385, 78.486, 10000);
    expect(Date.now() - tCache0).toBeLessThan(50);
    expect(cached?.places).toHaveLength(1);
    expect(cached?.places[0].name).toBe('City Police Station');

    vi.unstubAllGlobals();
  });

  it('Module 2: Orders Primary & Secondary contacts and falls back to Secondary when Primary call fails', async () => {
    const contacts: EmergencyContact[] = [
      { id: 'pre1', name: 'Police', phone: '112', relationship: 'Emergency', isPredefined: true, order: 1 },
      { id: 'c2', name: 'Sister', phone: '+919876500002', relationship: 'Sister', isPredefined: false, isSecondary: true, order: 2 },
      { id: 'c1', name: 'Mother', phone: '+919876500001', relationship: 'Mother', isPredefined: false, isPrimary: true, order: 1 },
    ];

    const ordered = resolveOrderedSosContacts(contacts);
    expect(ordered.primary?.id).toBe('c1');
    expect(ordered.secondary?.id).toBe('c2');
    expect(ordered.callOrder.map((c) => c.id)).toEqual(['c1', 'c2']);

    const executePrimaryCallOnce = vi
      .fn()
      .mockResolvedValueOnce({ callState: 'FAILED', dialerResult: null })
      .mockResolvedValueOnce({
        callState: 'CALL_INITIATED',
        dialerResult: { opened: true, status: 'dialer_opened', target: '+919876500002' },
      });

    const outcome = await executePrimarySecondaryCallPolicy({
      targets: ordered.callOrder.map((c) => c.phone),
      incidentId: 'INC-CALL-1',
      autoPrimaryCallEnabled: true,
      executePrimaryCallOnce,
      executeDialerHandoffOnce: vi.fn(),
    });

    expect(executePrimaryCallOnce).toHaveBeenCalledTimes(2);
    expect(outcome.usedSecondaryFallback).toBe(true);
    expect(outcome.attemptedTarget).toBe('+919876500002');
    expect(outcome.callState).toBe('CALL_INITIATED');
  });

  it('Module 3: Publishes incident to Community Feed after confirmation, hides exact GPS, deduplicates, and supports interactions', async () => {
    expect(approximateAreaFromCoords(17.385044, 78.486671)).toBe('Near 17.39, 78.49 (~1 km area)');

    const postRes = await fetch(`${baseUrl}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'reporter_1' },
      body: JSON.stringify({
        incidentId: 'INC-FEED-1',
        authorName: 'Ananya',
        isAnonymous: true,
        category: 'harassment_reported',
        title: 'Poor street lighting',
        content: 'Streetlights out near bus stop',
        latitude: 17.385044,
        longitude: 78.486671,
        city: 'Hyderabad',
      }),
    });
    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as {
      post: { id: string; authorName: string; approximateLocation: string };
    };
    expect(created.post.authorName).toBe('Anonymous Member');
    expect(created.post.approximateLocation).not.toContain('17.385044');

    // Deduplicates same incidentId
    const dupRes = await fetch(`${baseUrl}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'reporter_1' },
      body: JSON.stringify({
        incidentId: 'INC-FEED-1',
        content: 'Streetlights out near bus stop',
      }),
    });
    const dupJson = (await dupRes.json()) as { deduplicated?: boolean };
    expect(dupJson.deduplicated).toBe(true);

    // Interactions: helpful + outdated
    const helpRes = await fetch(`${baseUrl}/posts/${created.post.id}/interact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'viewer_1' },
      body: JSON.stringify({ action: 'helpful' }),
    });
    const helpJson = (await helpRes.json()) as { helpfulCount: number };
    expect(helpJson.helpfulCount).toBe(1);
  });
});
