import { buildAuthorizedHeaders } from '@/services/cloud/auth-headers';

export interface RemoteCommunityPost {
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
  outdatedCount: number;
  reportCount: number;
  serverTimestamp: number;
  pendingSync?: boolean;
}

async function authHeaders(userId: string): Promise<Record<string, string>> {
  return buildAuthorizedHeaders(userId);
}

export async function fetchRemoteCommunityPosts(
  userId: string,
  opts?: { limit?: number; offset?: number; city?: string },
): Promise<{ posts: RemoteCommunityPost[]; hasMore: boolean }> {
  if (typeof fetch !== 'function') return { posts: [], hasMore: false };
  try {
    const params = new URLSearchParams();
    if (opts?.limit) params.set('limit', String(opts.limit));
    if (opts?.offset) params.set('offset', String(opts.offset));
    if (opts?.city) params.set('city', opts.city);
    const res = await fetch(`/api/community/posts?${params.toString()}`, {
      headers: await authHeaders(userId),
    });
    if (!res.ok) return { posts: [], hasMore: false };
    const data = (await res.json()) as { posts?: RemoteCommunityPost[]; hasMore?: boolean };
    return {
      posts: Array.isArray(data.posts) ? data.posts : [],
      hasMore: Boolean(data.hasMore),
    };
  } catch {
    return { posts: [], hasMore: false };
  }
}

export async function publishConfirmedIncidentToCommunity(params: {
  userId: string;
  authorName: string;
  incidentId: string;
  category: string;
  title: string;
  content: string;
  isAnonymous: boolean;
  latitude?: number | null;
  longitude?: number | null;
  voiceTranscript?: string | null;
  hasMediaAttachment?: boolean;
  city?: string;
  state?: string;
}): Promise<{ ok: boolean; post?: RemoteCommunityPost }> {
  if (typeof fetch !== 'function') return { ok: false };
  try {
    const res = await fetch('/api/community/posts', {
      method: 'POST',
      headers: await authHeaders(params.userId),
      body: JSON.stringify({
        incidentId: params.incidentId,
        authorName: params.authorName,
        isAnonymous: params.isAnonymous,
        category: params.category,
        title: params.title,
        content: params.content,
        latitude: params.latitude ?? null,
        longitude: params.longitude ?? null,
        voiceTranscript: params.voiceTranscript ?? null,
        hasMediaAttachment: Boolean(params.hasMediaAttachment),
        city: params.city ?? 'India',
        state: params.state ?? 'India',
      }),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as { post?: RemoteCommunityPost };
    return { ok: true, post: data.post };
  } catch {
    return { ok: false };
  }
}

export async function interactWithRemoteCommunityPost(
  userId: string,
  postId: string,
  action: 'helpful' | 'outdated' | 'report' | 'block_author',
): Promise<{
  ok: boolean;
  helpfulCount?: number;
  outdatedCount?: number;
  reportCount?: number;
  isHidden?: boolean;
}> {
  if (typeof fetch !== 'function') return { ok: false };
  try {
    const res = await fetch(`/api/community/posts/${encodeURIComponent(postId)}/interact`, {
      method: 'POST',
      headers: await authHeaders(userId),
      body: JSON.stringify({ action }),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as {
      helpfulCount?: number;
      outdatedCount?: number;
      reportCount?: number;
      isHidden?: boolean;
    };
    return { ok: true, ...data };
  } catch {
    return { ok: false };
  }
}
