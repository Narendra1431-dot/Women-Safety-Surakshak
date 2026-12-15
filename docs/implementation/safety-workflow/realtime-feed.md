# Realtime Feed

- `GET /api/community/posts` supports pagination (`limit`, `offset`) and server-timestamp descending ordering.
- `GET /api/community/stream` (Server-Sent Events) delivers `new_post` and `post_updated` events to connected `CommunityScreen` clients.
- `seenIncidentIds` prevents duplicate community posts for the same `incidentId`.
