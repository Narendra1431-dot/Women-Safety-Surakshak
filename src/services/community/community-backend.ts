import { Router, type Request, type Response } from 'express';

export interface CommunityFeedPostRecord {
  id: string;
  incidentId?: string | null;
  authorId: string;
  authorName: string;
  isAnonymous: boolean;
  category: string;
  title: string;
  content: string;
  voiceTranscript?: string | null;
  hasMediaAttachment: boolean;
  approximateLocation: string;
  city: string;
  state: string;
  helpfulCount: number;
  helpfulUserIds: string[];
  outdatedCount: number;
  outdatedUserIds: string[];
  reportCount: number;
  reportedByUserIds: string[];
  isHidden: boolean;
  serverTimestamp: number;
}

export interface CommunityBackendState {
  posts: CommunityFeedPostRecord[];
  seenIncidentIds: Map<string, string>;
  blockedAuthorsByUser: Map<string, Set<string>>;
  sseClients: Set<Response>;
}

const REPORT_HIDE_THRESHOLD = 3;

export function createCommunityBackendState(): CommunityBackendState {
  return {
    posts: [],
    seenIncidentIds: new Map(),
    blockedAuthorsByUser: new Map(),
    sseClients: new Set(),
  };
}

function broadcastCommunitySse(state: CommunityBackendState, event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of state.sseClients) {
    try {
      res.write(payload);
    } catch {
      state.sseClients.delete(res);
    }
  }
}

export function approximateAreaFromCoords(lat?: number | null, lng?: number | null): string {
  if (typeof lat !== 'number' || !Number.isFinite(lat) || typeof lng !== 'number' || !Number.isFinite(lng)) {
    return 'Approximate area unavailable';
  }
  // Round to 2 decimal places (~1.1 km) so exact home/GPS coordinates are never exposed publicly
  return `Near ${lat.toFixed(2)}, ${lng.toFixed(2)} (~1 km area)`;
}

export function createCommunityRouter(
  requireAuth: (req: Request, res: Response) => Promise<string | null>,
  sharedState?: CommunityBackendState,
): Router {
  const state = sharedState ?? createCommunityBackendState();
  const router = Router();

  router.get('/posts', async (req: Request, res: Response) => {
    const userId = (await requireAuth(req, res)) ?? 'guest_user';
    const limit = Math.max(1, Math.min(50, Number(req.query.limit ?? 20) || 20));
    const offset = Math.max(0, Number(req.query.offset ?? 0) || 0);
    const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
    const blocked = state.blockedAuthorsByUser.get(userId) ?? new Set<string>();

    const visible = state.posts
      .filter((p) => {
        if (p.isHidden) return false;
        if (blocked.has(p.authorId)) return false;
        if (city && p.city.toLowerCase() !== city) return false;
        return true;
      })
      .sort((a, b) => b.serverTimestamp - a.serverTimestamp);

    const page = visible.slice(offset, offset + limit).map((p) => ({
      id: p.id,
      incidentId: p.incidentId ?? null,
      authorId: p.isAnonymous ? 'anonymous_member' : p.authorId,
      authorName: p.isAnonymous ? 'Anonymous Member' : p.authorName,
      isAnonymous: p.isAnonymous,
      category: p.category,
      title: p.title,
      content: p.content,
      voiceTranscript: p.voiceTranscript ?? null,
      hasMediaAttachment: p.hasMediaAttachment,
      approximateLocation: p.approximateLocation,
      city: p.city,
      state: p.state,
      helpfulCount: p.helpfulCount,
      outdatedCount: p.outdatedCount,
      reportCount: p.reportCount,
      serverTimestamp: p.serverTimestamp,
    }));

    res.json({
      posts: page,
      total: visible.length,
      hasMore: offset + limit < visible.length,
    });
  });

  router.post('/posts', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;

    const body = (req.body ?? {}) as {
      incidentId?: string | null;
      authorName?: string;
      isAnonymous?: boolean;
      category?: string;
      title?: string;
      content?: string;
      voiceTranscript?: string | null;
      hasMediaAttachment?: boolean;
      latitude?: number | null;
      longitude?: number | null;
      approximateLocation?: string;
      city?: string;
      state?: string;
    };

    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 1000) : '';
    if (!content) {
      res.status(400).json({ error: 'Post content is required' });
      return;
    }

    const incidentId =
      typeof body.incidentId === 'string' && body.incidentId.trim()
        ? body.incidentId.trim()
        : null;

    if (incidentId && state.seenIncidentIds.has(incidentId)) {
      const existingId = state.seenIncidentIds.get(incidentId);
      const existing = state.posts.find((p) => p.id === existingId);
      if (existing) {
        res.json({ post: existing, deduplicated: true });
        return;
      }
    }

    const now = Date.now();
    const isAnonymous = Boolean(body.isAnonymous);
    const post: CommunityFeedPostRecord = {
      id: `comm_${now}_${Math.random().toString(36).slice(2, 7)}`,
      incidentId,
      authorId: userId,
      authorName: isAnonymous
        ? 'Anonymous Member'
        : (typeof body.authorName === 'string' && body.authorName.trim()) || 'Community Member',
      isAnonymous,
      category:
        typeof body.category === 'string' && body.category.trim()
          ? body.category.trim()
          : 'safety_update',
      title:
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 140)
          : 'Community Safety Update',
      content,
      voiceTranscript:
        typeof body.voiceTranscript === 'string' && body.voiceTranscript.trim()
          ? body.voiceTranscript.trim().slice(0, 500)
          : null,
      hasMediaAttachment: Boolean(body.hasMediaAttachment),
      approximateLocation:
        typeof body.approximateLocation === 'string' && body.approximateLocation.trim()
          ? body.approximateLocation.trim()
          : approximateAreaFromCoords(body.latitude, body.longitude),
      city: typeof body.city === 'string' && body.city.trim() ? body.city.trim() : 'India',
      state: typeof body.state === 'string' && body.state.trim() ? body.state.trim() : 'India',
      helpfulCount: 0,
      helpfulUserIds: [],
      outdatedCount: 0,
      outdatedUserIds: [],
      reportCount: 0,
      reportedByUserIds: [],
      isHidden: false,
      serverTimestamp: now,
    };

    state.posts.unshift(post);
    if (state.posts.length > 200) {
      state.posts.length = 200;
    }
    if (incidentId) {
      state.seenIncidentIds.set(incidentId, post.id);
    }

    const publicPost = {
      id: post.id,
      incidentId: post.incidentId,
      authorId: post.isAnonymous ? 'anonymous_member' : post.authorId,
      authorName: post.authorName,
      isAnonymous: post.isAnonymous,
      category: post.category,
      title: post.title,
      content: post.content,
      voiceTranscript: post.voiceTranscript,
      hasMediaAttachment: post.hasMediaAttachment,
      approximateLocation: post.approximateLocation,
      city: post.city,
      state: post.state,
      helpfulCount: 0,
      outdatedCount: 0,
      reportCount: 0,
      serverTimestamp: post.serverTimestamp,
    };

    broadcastCommunitySse(state, 'new_post', publicPost);
    res.status(201).json({ post: publicPost });
  });

  router.post('/posts/:id/interact', async (req: Request, res: Response) => {
    const userId = await requireAuth(req, res);
    if (!userId) return;

    const postId = String(req.params.id ?? '');
    const post = state.posts.find((p) => p.id === postId);
    if (!post) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    const action = (req.body as { action?: string })?.action;
    if (action === 'helpful') {
      if (!post.helpfulUserIds.includes(userId)) {
        post.helpfulUserIds.push(userId);
        post.helpfulCount = post.helpfulUserIds.length;
      }
    } else if (action === 'outdated') {
      if (!post.outdatedUserIds.includes(userId)) {
        post.outdatedUserIds.push(userId);
        post.outdatedCount = post.outdatedUserIds.length;
      }
    } else if (action === 'report') {
      if (!post.reportedByUserIds.includes(userId)) {
        post.reportedByUserIds.push(userId);
        post.reportCount = post.reportedByUserIds.length;
        if (post.reportCount >= REPORT_HIDE_THRESHOLD) {
          post.isHidden = true;
        }
      }
    } else if (action === 'block_author') {
      const set = state.blockedAuthorsByUser.get(userId) ?? new Set<string>();
      set.add(post.authorId);
      state.blockedAuthorsByUser.set(userId, set);
    } else {
      res.status(400).json({ error: 'Unsupported interaction action' });
      return;
    }

    broadcastCommunitySse(state, 'post_updated', {
      id: post.id,
      helpfulCount: post.helpfulCount,
      outdatedCount: post.outdatedCount,
      reportCount: post.reportCount,
      isHidden: post.isHidden,
    });
    res.json({
      id: post.id,
      helpfulCount: post.helpfulCount,
      outdatedCount: post.outdatedCount,
      reportCount: post.reportCount,
      isHidden: post.isHidden,
    });
  });

  router.get('/stream', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    state.sseClients.add(res);
    _req.on('close', () => {
      state.sseClients.delete(res);
    });
  });

  return router;
}
