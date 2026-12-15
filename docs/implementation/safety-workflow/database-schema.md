# Database Schema

- **Express Backend (`CommunityBackendState`)**: `posts` (`CommunityFeedPostRecord[]`), `seenIncidentIds` (idempotency map), `blockedAuthorsByUser`, and `sseClients`.
- **Client Stores**: `useUserStore` (`EmergencyContact` with `isPrimary` and `isSecondary`), `useSafetyStore` (`IncidentReport` with `communityPostId`, `attachments`, `voiceTranscriptions`), `surakshak_nearby_cache_v1` in `localStorage`.
