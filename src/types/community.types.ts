import type { Timestamp } from '@/types/common.types';

export type PostType = 'text' | 'location' | 'image' | 'help_request' | 'incident';
export type CommunityTab = 'city' | 'all_india';

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorPhotoUrl: string;
  content: string;
  type: PostType;
  isAnonymous: boolean;
  locationUrl: string | null;
  imageUrl: string | null;
  city: string;
  state: string;
  reportCount: number;
  isHidden: boolean;
  createdAt: Timestamp;
}

export interface CreatePostInput {
  content: string;
  type: PostType;
  isAnonymous: boolean;
  locationUrl?: string;
  imageUrl?: string;
  city: string;
  state: string;
}
