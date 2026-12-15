import releaseMeta from '../src/constants/release.json';

export interface WorkerEnv {
  ASSETS?: { fetch: (request: Request) => Promise<Response> };
  GOOGLE_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GOOGLE_CLOUD_PROJECT_NUMBER?: string;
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

function corsHeaders(request?: Request): Record<string, string> {
  const origin = request?.headers.get('Origin') ?? '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-user-id',
  };
}

function jsonResponse(data: unknown, status = 200, request?: Request): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      ...corsHeaders(request),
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
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        runtime: 'cloudflare-workers',
        projectNumber: env.GOOGLE_CLOUD_PROJECT_NUMBER ?? null,
        googleApiConfigured: Boolean(env.GOOGLE_API_KEY),
        geminiApiConfigured: Boolean(env.GEMINI_API_KEY),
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
      const visible = communityPosts
        .filter((p) => !p.isHidden)
        .sort((a, b) => b.serverTimestamp - a.serverTimestamp);
      return jsonResponse({ posts: visible, total: visible.length, hasMore: false });
    }

    if (pathname === '/api/community/posts' && request.method === 'POST') {
      const userId = request.headers.get('x-user-id')?.trim() || 'guest_user';
      const body = (await request.json().catch(() => ({}))) as Partial<WorkerCommunityPost> & {
        latitude?: number | null;
        longitude?: number | null;
      };
      const content = typeof body.content === 'string' ? body.content.trim().slice(0, 1000) : '';
      if (!content) {
        return jsonResponse({ error: 'Post content is required' }, 400);
      }
      const incidentId =
        typeof body.incidentId === 'string' && body.incidentId.trim() ? body.incidentId.trim() : null;
      if (incidentId && seenIncidentIds.has(incidentId)) {
        const existing = communityPosts.find((p) => p.id === seenIncidentIds.get(incidentId));
        if (existing) return jsonResponse({ post: existing, deduplicated: true });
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
        authorId: isAnonymous ? 'anonymous_member' : userId,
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
      communityPosts.unshift(post);
      if (incidentId) seenIncidentIds.set(incidentId, post.id);
      await broadcastSse('new_post', post);
      return jsonResponse({ post }, 201);
    }

    if (pathname.startsWith('/api/community/posts/') && pathname.endsWith('/interact') && request.method === 'POST') {
      const postId = pathname.slice('/api/community/posts/'.length, -'/interact'.length);
      const post = communityPosts.find((p) => p.id === postId);
      if (!post) return jsonResponse({ error: 'Post not found' }, 404, request);
      const body = (await request.json().catch(() => ({}))) as { action?: string };
      if (body.action === 'helpful') post.helpfulCount += 1;
      else if (body.action === 'outdated') post.outdatedCount += 1;
      else if (body.action === 'report') {
        post.reportCount += 1;
        if (post.reportCount >= 3) post.isHidden = true;
      } else {
        return jsonResponse({ error: 'Unsupported action' }, 400, request);
      }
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
      }, 200, request);
    }

    if (pathname.startsWith('/api/')) {
      return jsonResponse(
        {
          error: 'Endpoint requires Node.js Express + Firebase backend (see docs/deployment/cloudflare-architecture.md).',
          path: pathname,
        },
        501,
      );
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Surakshak Worker ready', { status: 200 });
  },
};
