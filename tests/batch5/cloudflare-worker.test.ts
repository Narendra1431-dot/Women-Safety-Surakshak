import { describe, expect, it, vi } from 'vitest';
import worker from '../../worker/index';

describe('Cloudflare Worker API Adapter', () => {
  it('serves /api/health without exposing secret values', async () => {
    const res = await worker.fetch(new Request('https://surakshak.example/api/health'), {
      GOOGLE_API_KEY: 'secret-value-never-returned',
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      runtime: string;
      googleApiConfigured: boolean;
    };
    expect(body.ok).toBe(true);
    expect(body.runtime).toBe('cloudflare-workers');
    expect(body.googleApiConfigured).toBe(true);
    expect(JSON.stringify(body)).not.toContain('secret-value-never-returned');
  });

  it('validates /api/nearby-help coordinates and falls back to Overpass when Google key is absent', async () => {
    const badRes = await worker.fetch(new Request('https://surakshak.example/api/nearby-help'), {});
    expect(badRes.status).toBe(400);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            elements: [{ id: 1, type: 'node', lat: 17.385, lon: 78.486, tags: { amenity: 'police', name: 'Central Police' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    const okRes = await worker.fetch(
      new Request('https://surakshak.example/api/nearby-help?lat=17.385&lng=78.486&radius=5000'),
      {},
    );
    expect(okRes.status).toBe(200);
    const json = (await okRes.json()) as { elements: unknown[]; provider: string };
    expect(json.provider).toBe('openstreetmap');
    expect(json.elements).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('creates community posts, hides exact GPS, and opens /api/community/stream SSE', async () => {
    const postRes = await worker.fetch(
      new Request('https://surakshak.example/api/community/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer verified-token',
          'x-user-id': 'cf_user_1',
        },
        body: JSON.stringify({
          incidentId: 'CF-INC-1',
          isAnonymous: true,
          content: 'Streetlights offline near junction',
          latitude: 17.385044,
          longitude: 78.486671,
        }),
      }),
      {
        // Test-injected verifier mirrors firebase-admin verifyIdToken in production.
        tokenVerifier: async (token: string, projectId: string) =>
          token === 'verified-token' && projectId === 'surakshak-test' ? { uid: 'cf_user_1' } : null,
        FIREBASE_PROJECT_ID: 'surakshak-test',
      },
    );
    expect(postRes.status).toBe(201);
    const postJson = (await postRes.json()) as {
      post: { id: string; approximateLocation: string; authorName: string };
    };
    expect(postJson.post.authorName).toBe('Anonymous Member');
    expect(postJson.post.approximateLocation).toBe('Near 17.39, 78.49 (~1 km area)');

    const interactRes = await worker.fetch(
      new Request(`https://surakshak.example/api/community/posts/${postJson.post.id}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'helpful' }),
      }),
      {},
    );
    expect(interactRes.status).toBe(200);
    const interactJson = (await interactRes.json()) as { helpfulCount: number };
    expect(interactJson.helpfulCount).toBe(1);

    const optRes = await worker.fetch(
      new Request('https://surakshak.example/api/health', { method: 'OPTIONS' }),
      {},
    );
    expect(optRes.status).toBe(204);

    const ac = new AbortController();
    const sseRes = await worker.fetch(
      new Request('https://surakshak.example/api/community/stream', { signal: ac.signal }),
      {},
    );
    expect(sseRes.headers.get('Content-Type')).toBe('text/event-stream');
    const reader = sseRes.body!.getReader();
    const first = await reader.read();
    const text = new TextDecoder().decode(first.value);
    expect(text).toContain('event: connected');
    ac.abort();
  });
});
