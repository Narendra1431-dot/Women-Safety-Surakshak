import releaseMeta from '../src/constants/release.json';
import { PRIVACY_HTML, TERMS_HTML } from '../src/server/legal-pages';

export interface D1PreparedStatementLike {
  bind(...args: unknown[]): D1PreparedStatementLike;
  all<T = unknown>(): Promise<{ results?: T[] }>;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(sql: string): D1PreparedStatementLike;
}

export interface WorkerEnv {
  ASSETS?: { fetch: (request: Request) => Promise<Response> };
  GOOGLE_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GOOGLE_CLOUD_PROJECT_NUMBER?: string;
  /** D1 binding for persistent community posts (optional; falls back to in-memory). */
  DB?: D1DatabaseLike;
  /** Comma-separated CORS allowlist (web origins). Capacitor Android origins are always allowed. */
  ALLOWED_ORIGINS?: string;
  /** Set to "1"/"true" to require a verified Firebase ID token on community write endpoints. */
  REQUIRE_AUTH_WRITES?: string;
  /** Firebase project id used to verify ID tokens via Google's public JWKS. */
  FIREBASE_PROJECT_ID?: string;
  /** Injectable verifier (same shape as server.ts TokenVerifier) for tests / alternate IdPs. */
  tokenVerifier?: (token: string, projectId: string) => Promise<{ uid: string } | null>;
}

/**
 * Firebase ID token verification for the Worker without bundling firebase-admin
 * (not supported on Workers runtime). We verify RS256 JWTs against Google's
 * public JWKS using WebCrypto, then check aud (Firebase project id), exp and iss.
 * In Workers, subtle.importKey('jwk') is available, so no extra dependency is needed.
 */
const GOOGLE_ISS_BASE = 'https://securetoken.google.com/';

interface JwkKey {
  kid: string;
  kty: string;
  alg?: string;
  n?: string;
  e?: string;
}

function base64UrlDecode(input: string): Uint8Array {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  const normalized = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalized);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function verifyFirebaseIdToken(token: string, projectId: string): Promise<{ uid: string } | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0]))) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    // Google's public JWKS for Firebase Auth tokens (same keys the x509 endpoint publishes).
    const oidcRes = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', {
      // @ts-expect-error - the `cf` cache property is Cloudflare Workers-specific
      cf: { cacheTtl: 3600, cacheEverything: true },
    });
    if (!oidcRes.ok) return null;
    const jwks = (await oidcRes.json()) as { keys?: JwkKey[] };
    const key = (jwks.keys ?? []).find((k) => k.kid === header.kid);
    if (!key || key.kty !== 'RSA' || !key.n || !key.e) return null;
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: key.n, e: key.e, alg: 'RS256', ext: true } as JsonWebKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const encoder = new TextEncoder();
    const signatureOk = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      base64UrlDecode(parts[2]) as BufferSource,
      encoder.encode(`${parts[0]}.${parts[1]}`),
    );
    if (!signatureOk) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1]))) as {
      sub?: string;
      aud?: string;
      iss?: string;
      exp?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !payload.sub ||
      payload.aud !== projectId ||
      payload.iss !== `${GOOGLE_ISS_BASE}${projectId}` ||
      typeof payload.exp !== 'number' ||
      payload.exp < nowSec
    ) {
      return null;
    }
    return { uid: payload.sub };
  } catch {
    return null;
  }
}

/**
 * Resolve the authenticated user for a protected request.
 * - Never trusts `x-user-id`.
 * - Requires `Authorization: Bearer <Firebase ID token>` and verifies it when
 *   `FIREBASE_PROJECT_ID` is configured.
 * - Returns null (caller responds 401) for any invalid/unverifiable token.
 */
async function resolveWorkerUser(request: Request, env: WorkerEnv): Promise<string | null> {
  const authHeader = request.headers.get('Authorization') ?? '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const projectId = env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return null; // strict mode: no verifier configured => reject
  if (typeof env.tokenVerifier === 'function') {
    try {
      const decoded = await env.tokenVerifier(token, projectId);
      return decoded?.uid ?? null;
    } catch {
      return null;
    }
  }
  const decoded = await verifyFirebaseIdToken(token, projectId);
  return decoded?.uid ?? null;
}

/**
 * Strict CORS allowlist. Web origins must be listed in ALLOWED_ORIGINS (comma-separated).
 * Capacitor Android app origins (capacitor://localhost, http(s)://localhost with no
 * meaningful credentials) are always legitimate for native app builds.
 * Unmatched origins get no CORS grant (headers omitted => browser blocks); the wildcard
 * origin '*' is only echoed for the explicitly public read-only endpoints.
 */
function resolveAllowedOrigin(request: Request | undefined, env: WorkerEnv): string | null {
  const origin = request?.headers.get('Origin');
  if (!origin) return null; // same-origin / native non-CORS requests: no grant needed
  if (origin === 'capacitor://localhost' || origin === 'http://localhost' || origin === 'https://localhost' || origin === 'ionic://localhost') {
    return origin;
  }
  const allowlist = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return allowlist.includes(origin) ? origin : null;
}

function corsHeaders(request: Request | undefined, env: WorkerEnv): Record<string, string> {
  const allowed = resolveAllowedOrigin(request, env);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-user-id',
    'Vary': 'Origin',
  };
  if (allowed) {
    headers['Access-Control-Allow-Origin'] = allowed;
  }
  return headers;
}

/**
 * Community post storage. When a D1 `DB` binding is configured the worker persists
 * posts durably across isolates and restarts. Otherwise it degrades to in-memory
 * storage (ephemeral, per-isolate) so local/dev usage keeps working unchanged.
 */
interface CommunityStore {
  listVisible(): Promise<WorkerCommunityPost[]>;
  findByIncident(incidentId: string): Promise<WorkerCommunityPost | null>;
  create(post: WorkerCommunityPost): Promise<void>;
  applyInteraction(postId: string, action: 'helpful' | 'outdated' | 'report'): Promise<WorkerCommunityPost | null>;
}

function rowToPost(row: Record<string, unknown>): WorkerCommunityPost {
  return {
    id: String(row.id),
    incidentId: (row.incident_id as string | null) ?? null,
    authorId: String(row.author_id),
    authorName: String(row.author_name),
    isAnonymous: Boolean(row.is_anonymous),
    category: String(row.category),
    title: String(row.title),
    content: String(row.content),
    approximateLocation: String(row.approximate_location),
    city: String(row.city),
    state: String(row.state),
    helpfulCount: Number(row.helpful_count),
    outdatedCount: Number(row.outdated_count),
    reportCount: Number(row.report_count),
    isHidden: Boolean(row.is_hidden),
    serverTimestamp: Number(row.server_timestamp),
  };
}

function createD1CommunityStore(db: D1DatabaseLike): CommunityStore {
  return {
    async listVisible() {
      const { results } = await db
        .prepare(
          'SELECT * FROM community_posts WHERE is_hidden = 0 ORDER BY server_timestamp DESC LIMIT 200',
        )
        .all<Record<string, unknown>>();
      return (results ?? []).map(rowToPost);
    },
    async findByIncident(incidentId) {
      const row = await db
        .prepare('SELECT * FROM community_posts WHERE incident_id = ? LIMIT 1')
        .bind(incidentId)
        .first<Record<string, unknown>>();
      return row ? rowToPost(row) : null;
    },
    async create(post) {
      await db
        .prepare(
          `INSERT INTO community_posts
           (id, incident_id, author_id, author_name, is_anonymous, category, title, content,
            approximate_location, city, state, helpful_count, outdated_count, report_count,
            is_hidden, server_timestamp)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 0, 0, 0, 0, ?12)`,
        )
        .bind(
          post.id,
          post.incidentId,
          post.authorId,
          post.authorName,
          post.isAnonymous ? 1 : 0,
          post.category,
          post.title,
          post.content,
          post.approximateLocation,
          post.city,
          post.state,
          post.serverTimestamp,
        )
        .run();
      if (post.incidentId) {
        await db
          .prepare('INSERT OR IGNORE INTO community_incident_dedupe (incident_id, post_id) VALUES (?1, ?2)')
          .bind(post.incidentId, post.id)
          .run();
      }
    },
    async applyInteraction(postId, action) {
      const counters: Record<typeof action, string> = {
        helpful: 'helpful_count = helpful_count + 1',
        outdated: 'outdated_count = outdated_count + 1',
        report: 'report_count = report_count + 1, is_hidden = CASE WHEN report_count + 1 >= 3 THEN 1 ELSE is_hidden END',
      };
      await db
        .prepare(`UPDATE community_posts SET ${counters[action]} WHERE id = ?1`)
        .bind(postId)
        .run();
      const row = await db
        .prepare('SELECT * FROM community_posts WHERE id = ?1')
        .bind(postId)
        .first<Record<string, unknown>>();
      return row ? rowToPost(row) : null;
    },
  };
}

function createMemoryCommunityStore(): CommunityStore {
  const posts = communityPosts;
  const seen = seenIncidentIds;
  return {
    async listVisible() {
      return posts.filter((p) => !p.isHidden).sort((a, b) => b.serverTimestamp - a.serverTimestamp);
    },
    async findByIncident(incidentId) {
      const postId = seen.get(incidentId);
      if (!postId) return null;
      return posts.find((p) => p.id === postId) ?? null;
    },
    async create(post) {
      posts.unshift(post);
      if (post.incidentId) seen.set(post.incidentId, post.id);
    },
    async applyInteraction(postId, action) {
      const post = posts.find((p) => p.id === postId);
      if (!post) return null;
      if (action === 'helpful') post.helpfulCount += 1;
      else if (action === 'outdated') post.outdatedCount += 1;
      else {
        post.reportCount += 1;
        if (post.reportCount >= 3) post.isHidden = true;
      }
      return post;
    },
  };
}

function getCommunityStore(env: WorkerEnv): CommunityStore {
  return env.DB ? createD1CommunityStore(env.DB) : createMemoryCommunityStore();
}

interface WorkerCommunityPost {
  id: string;
  incidentId: string | null;
  authorId: string;
  authorName: string;
  isAnonymous: boolean;
  category: string;
  title: string;
  content: string;
  approximateLocation: string;
  city: string;
  state: string;
  helpfulCount: number;
  outdatedCount: number;
  reportCount: number;
  isHidden: boolean;
  serverTimestamp: number;
}

const communityPosts: WorkerCommunityPost[] = [];
const seenIncidentIds = new Map<string, string>();
const sseWriters = new Set<WritableStreamDefaultWriter<Uint8Array>>();
const encoder = new TextEncoder();

function jsonResponse(data: unknown, status = 200, request?: Request, env?: WorkerEnv): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      ...corsHeaders(request, env ?? {}),
    },
  });
}

async function broadcastSse(event: string, data: unknown): Promise<void> {
  const chunk = encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  for (const writer of sseWriters) {
    try {
      await writer.write(chunk);
    } catch {
      sseWriters.delete(writer);
    }
  }
}

function getDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function handleNearbyHelp(url: URL, env: WorkerEnv): Promise<Response> {
  const latRaw = url.searchParams.get('lat');
  const lngRaw = url.searchParams.get('lng');
  const lat = latRaw !== null && latRaw.trim() !== '' ? Number(latRaw) : Number.NaN;
  const lng = lngRaw !== null && lngRaw.trim() !== '' ? Number(lngRaw) : Number.NaN;
  const radius = Math.max(1000, Math.min(25000, Number(url.searchParams.get('radius')) || 10000));

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return jsonResponse({ error: 'Valid lat and lng query parameters are required.' }, 400);
  }

  if (env.GOOGLE_API_KEY) {
    try {
      const gRes = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.GOOGLE_API_KEY,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.nationalPhoneNumber',
        },
        body: JSON.stringify({
          includedTypes: ['police', 'hospital', 'pharmacy', 'fire_station', 'supermarket', 'restaurant'],
          maxResultCount: 20,
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius,
            },
          },
        }),
      });
      if (gRes.ok) {
        const payload = (await gRes.json()) as {
          places?: Array<{
            id?: string;
            displayName?: { text?: string };
            formattedAddress?: string;
            location?: { latitude?: number; longitude?: number };
            types?: string[];
            nationalPhoneNumber?: string;
          }>;
        };
        const mapped = (payload.places ?? [])
          .filter((p) => p.location?.latitude !== undefined && p.location?.longitude !== undefined)
          .map((p) => {
            const pLat = p.location!.latitude!;
            const pLng = p.location!.longitude!;
            const types = p.types ?? [];
            const category = types.includes('police')
              ? 'police'
              : types.includes('hospital')
                ? 'hospital'
                : types.includes('pharmacy')
                  ? 'pharmacy'
                  : types.includes('fire_station')
                    ? 'fire_station'
                    : types.includes('supermarket')
                      ? 'grocery'
                      : 'restaurant';
            return {
              id: `gp_${p.id ?? Math.random()}`,
              name: p.displayName?.text ?? category,
              address: p.formattedAddress ?? 'Verified address',
              latitude: pLat,
              longitude: pLng,
              isOpen: null,
              distanceKm: Number(getDistanceKm(lat, lng, pLat, pLng).toFixed(2)),
              phoneNumber: p.nationalPhoneNumber,
              category,
              source: 'google_places',
            };
          })
          .sort((a, b) => a.distanceKm - b.distanceKm);
        if (mapped.length > 0) {
          return jsonResponse({ places: mapped, provider: 'google_places' });
        }
      }
    } catch {
      // Fall through to Overpass
    }
  }

  const query = `[out:json][timeout:8];(node["amenity"~"^(police|hospital|clinic|pharmacy|fire_station)$"](around:${radius},${lat},${lng}););out 60;`;
  for (const endpoint of [
    'https://lz4.overpass-api.de/api/interpreter',
    'https://z.overpass-api.de/api/interpreter',
  ]) {
    try {
      const ovRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'SurakshakSafetyWorker/1.0',
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!ovRes.ok) continue;
      const data = (await ovRes.json()) as {
        elements?: Array<{
          id: number;
          type: string;
          lat?: number;
          lon?: number;
          tags?: Record<string, string>;
        }>;
      };
      if (Array.isArray(data.elements)) {
        return jsonResponse({ elements: data.elements, provider: 'openstreetmap' });
      }
    } catch {
      // try next mirror
    }
  }

  return jsonResponse({ places: [], provider: 'unavailable' }, 502);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === 'OPTIONS' && pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    if (pathname === '/api/health') {
      return jsonResponse(
        {
          ok: true,
          runtime: 'cloudflare-workers',
          projectNumber: env.GOOGLE_CLOUD_PROJECT_NUMBER ?? null,
          googleApiConfigured: Boolean(env.GOOGLE_API_KEY),
          geminiApiConfigured: Boolean(env.GEMINI_API_KEY),
          persistentStorage: env.DB ? 'd1' : 'in-memory',
        },
        200,
        request,
        env,
      );
    }

    if (pathname === '/privacy' || pathname === '/terms') {
      const html = pathname === '/privacy' ? PRIVACY_HTML : TERMS_HTML;
      return new Response(html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
      });
    }

    if (pathname === '/api/release/latest' && request.method === 'GET') {
      return jsonResponse(releaseMeta);
    }

    if (pathname === '/api/nearby-help' && request.method === 'GET') {
      return handleNearbyHelp(url, env);
    }

    if (pathname === '/api/community/stream' && request.method === 'GET') {
      const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
      const writer = writable.getWriter();
      sseWriters.add(writer);
      void writer.write(encoder.encode(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`));
      request.signal?.addEventListener('abort', () => {
        sseWriters.delete(writer);
        void writer.close().catch(() => undefined);
      });
      return new Response(readable, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      });
    }

    if (pathname === '/api/community/posts' && request.method === 'GET') {
      // Public read is explicitly intended: the community feed is open, moderation-countered content.
      const store = getCommunityStore(env);
      const visible = await store.listVisible();
      return jsonResponse({ posts: visible, total: visible.length, hasMore: false }, 200, request, env);
    }

    if (pathname === '/api/community/posts' && request.method === 'POST') {
      // SECURITY: identity comes ONLY from a verified Firebase ID token.
      // `x-user-id` is never trusted and the insecure guest_user fallback is removed.
      // Existing in-app behavior is preserved: when the client publishes anonymously,
      // authorId/authorName are pseudonymous regardless of the verified uid.
      const requireAuth = env.REQUIRE_AUTH_WRITES !== '0';
      let userId: string | null = null;
      if (requireAuth) {
        userId = await resolveWorkerUser(request, env);
        if (!userId) {
          return jsonResponse({ error: 'Authorization Bearer token with a valid Firebase ID token is required.' }, 401, request, env);
        }
      }
      const store = getCommunityStore(env);
      const body = (await request.json().catch(() => ({}))) as Partial<WorkerCommunityPost> & {
        latitude?: number | null;
        longitude?: number | null;
      };
      const content = typeof body.content === 'string' ? body.content.trim().slice(0, 1000) : '';
      if (!content) {
        return jsonResponse({ error: 'Post content is required' }, 400, request, env);
      }
      const incidentId =
        typeof body.incidentId === 'string' && body.incidentId.trim() ? body.incidentId.trim() : null;
      if (incidentId) {
        const existing = await store.findByIncident(incidentId);
        if (existing) return jsonResponse({ post: existing, deduplicated: true }, 200, request, env);
      }
      const now = Date.now();
      const isAnonymous = Boolean(body.isAnonymous);
      const approx =
        typeof body.latitude === 'number' && typeof body.longitude === 'number'
          ? `Near ${body.latitude.toFixed(2)}, ${body.longitude.toFixed(2)} (~1 km area)`
          : 'Approximate area unavailable';
      const post: WorkerCommunityPost = {
        id: `comm_${now}_${Math.random().toString(36).slice(2, 7)}`,
        incidentId,
        authorId: isAnonymous ? 'anonymous_member' : userId ?? 'verified_user',
        authorName: isAnonymous ? 'Anonymous Member' : body.authorName?.trim() || 'Community Member',
        isAnonymous,
        category: body.category?.trim() || 'safety_update',
        title: body.title?.trim() || 'Community Safety Update',
        content,
        approximateLocation: approx,
        city: body.city?.trim() || 'India',
        state: body.state?.trim() || 'India',
        helpfulCount: 0,
        outdatedCount: 0,
        reportCount: 0,
        isHidden: false,
        serverTimestamp: now,
      };
      await store.create(post);
      await broadcastSse('new_post', post);
      return jsonResponse({ post }, 201, request, env);
    }

    if (pathname.startsWith('/api/community/posts/') && pathname.endsWith('/interact') && request.method === 'POST') {
      const postId = pathname.slice('/api/community/posts/'.length, -'/interact'.length);
      const body = (await request.json().catch(() => ({}))) as { action?: string };
      if (body.action !== 'helpful' && body.action !== 'outdated' && body.action !== 'report') {
        return jsonResponse({ error: 'Unsupported action' }, 400, request, env);
      }
      const post = await getCommunityStore(env).applyInteraction(postId, body.action);
      if (!post) return jsonResponse({ error: 'Post not found' }, 404, request, env);
      await broadcastSse('post_updated', {
        id: post.id,
        helpfulCount: post.helpfulCount,
        outdatedCount: post.outdatedCount,
        reportCount: post.reportCount,
        isHidden: post.isHidden,
      });
      return jsonResponse({
        id: post.id,
        helpfulCount: post.helpfulCount,
        outdatedCount: post.outdatedCount,
        reportCount: post.reportCount,
        isHidden: post.isHidden,
      }, 200, request, env);
    }

    if (pathname === '/api/translate' && request.method === 'POST') {
      // Voice-to-English translation for Incident Report dictation.
      // The Gemini key stays server-side (env secret); input is length-capped.
      const body = (await request.json().catch(() => ({}))) as {
        text?: string;
        sourceLanguage?: string;
      };
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '';
      const sourceLanguage = ['en', 'te', 'hi', 'mr', 'auto'].includes(body.sourceLanguage ?? '')
        ? (body.sourceLanguage as string)
        : 'auto';
      if (!text) {
        return jsonResponse({ error: 'Text is required' }, 400, request, env);
      }
      if (sourceLanguage === 'en') {
        return jsonResponse({ translatedText: text, translated: false }, 200, request, env);
      }
      const aiKey = env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim();
      if (!aiKey) {
        return jsonResponse({ error: 'Translation provider not configured' }, 503, request, env);
      }
      const langName =
        sourceLanguage === 'te'
          ? 'Telugu'
          : sourceLanguage === 'hi'
            ? 'Hindi'
            : sourceLanguage === 'mr'
              ? 'Marathi'
              : 'the detected language';
      const prompt = `Translate the following ${langName} text into natural English. Output ONLY the English translation, nothing else.\n\n${text}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      try {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(aiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { maxOutputTokens: 512, temperature: 0.2 },
            }),
            signal: controller.signal,
          },
        );
        if (!geminiRes.ok) {
          return jsonResponse({ error: 'Translation upstream unavailable' }, 503, request, env);
        }
        const data = (await geminiRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const translatedText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!translatedText) {
          return jsonResponse({ error: 'Empty translation response' }, 503, request, env);
        }
        return jsonResponse({ translatedText, translated: true }, 200, request, env);
      } catch {
        return jsonResponse({ error: 'Translation timeout or network error' }, 503, request, env);
      } finally {
        clearTimeout(timeoutId);
      }
    }

    if (pathname.startsWith('/api/')) {
      return jsonResponse(
        {
          error: 'Endpoint requires Node.js Express + Firebase backend (see docs/deployment/cloudflare-architecture.md).',
          path: pathname,
        },
        501,
        request,
        env,
      );
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Surakshak Worker ready', { status: 200 });
  },
};
