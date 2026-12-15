# Incident-to-Community Flow

- `IncidentReportScreen.handleSubmit` submits the incident report and awaits `syncPendingIncidents(userId)`.
- Only after backend confirmation (`status !== 'queued_offline'`) does it call `publishConfirmedIncidentToCommunity()` (`POST /api/community/posts`) with the same `incidentId`.
- `POST /api/community/posts` deduplicates by `incidentId` and broadcasts `new_post` over `/api/community/stream` SSE so connected users see the post immediately at the top of `CommunityScreen`.
