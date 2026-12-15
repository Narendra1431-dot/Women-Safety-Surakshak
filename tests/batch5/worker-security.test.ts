import { describe, expect, it, vi } from 'vitest';
import worker from '../../worker/index';

const BASE = 'https://surakshak.example';

function postReq(env: Record<string, string>, overrides?: Partial<RequestInit>): Request {
  return new Request(`${BASE}/api/community/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(overrides?.headers as object) },
    body: JSON.stringify({ content: 'security regression post' }),
    ...overrides,
  }) as Request;
}

describe('Worker security regressions', () => {
  it('rejects community writes without Authorization (no guest_user fallback, x-user-id ignored)', async () => {
    const res = await worker.fetch(postReq({}), { FIREBASE_PROJECT_ID: 'test-project' });
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/Bearer/i);
    expect(JSON.stringify(body)).not.toContain('guest_user');
  });

  it('rejects writes even when a spoofed x-user-id header is present', async () => {
    const res = await worker.fetch(
      postReq({}, { headers: { 'Content-Type': 'application/json', 'x-user-id': 'attacker' } }),
      { FIREBASE_PROJECT_ID: 'test-project' },
    );
    expect(res.status).toBe(401);
  });

  it('rejects malformed / tampered Bearer tokens', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ keys: [] }), { status: 200 })),
    );
    const tampered = `a.b.${btoa('sig').replace(/=/g, '')}`;
    const res = await worker.fetch(
      postReq({}, { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tampered}` } }),
      { FIREBASE_PROJECT_ID: 'test-project' },
    );
    expect(res.status).toBe(401);
    vi.unstubAllGlobals();
  });

  it('requires FIREBASE_PROJECT_ID before accepting any Bearer token (strict mode)', async () => {
    const res = await worker.fetch(
      postReq({}, { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer some-token' } }),
      {},
    );
    expect(res.status).toBe(401);
  });

  it('CORS: unknown origins get no Access-Control-Allow-Origin grant', async () => {
    const res = await worker.fetch(
      new Request(`${BASE}/api/health`, { headers: { Origin: 'https://evil.example' } }),
      { ALLOWED_ORIGINS: 'https://surakshak.example' },
    );
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('CORS: allowlisted origins are echoed', async () => {
    const res = await worker.fetch(
      new Request(`${BASE}/api/health`, { headers: { Origin: 'https://surakshak.example' } }),
      { ALLOWED_ORIGINS: 'https://surakshak.example' },
    );
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://surakshak.example');
  });

  it('CORS: Capacitor Android origins are legitimate', async () => {
    for (const origin of ['capacitor://localhost', 'http://localhost', 'ionic://localhost']) {
      const res = await worker.fetch(new Request(`${BASE}/api/health`, { headers: { Origin: origin } }), {
        ALLOWED_ORIGINS: '',
      });
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    }
  });

  it('CORS preflight honors the allowlist for OPTIONS', async () => {
    const denied = await worker.fetch(
      new Request(`${BASE}/api/community/posts`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' },
      }),
      { ALLOWED_ORIGINS: 'https://surakshak.example' },
    );
    expect(denied.status).toBe(204);
    expect(denied.headers.get('Access-Control-Allow-Origin')).toBeNull();

    const allowed = await worker.fetch(
      new Request(`${BASE}/api/community/posts`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://surakshak.example' },
      }),
      { ALLOWED_ORIGINS: 'https://surakshak.example' },
    );
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('https://surakshak.example');
  });

  it('/api/health never leaks secret values and keeps reporting persistentStorage', async () => {
    const res = await worker.fetch(new Request(`${BASE}/api/health`), {
      GOOGLE_API_KEY: 'SUPER-SECRET-KEY',
      GEMINI_API_KEY: 'SUPER-SECRET-GEMINI',
      ALLOWED_ORIGINS: 'https://x.example',
      REQUIRE_AUTH_WRITES: '1',
      FIREBASE_PROJECT_ID: 'proj',
      DB: { prepare: () => ({}) },
    } as never);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain('SUPER-SECRET-KEY');
    expect(text).not.toContain('SUPER-SECRET-GEMINI');
    expect(text).toContain('"persistentStorage":"d1"');
  });
});
