# Messaging System

- Connection requests (`POST /api/radar/connections/request`) require explicit `Accept` / `Reject` (`POST /api/radar/connections/respond`) before normal 1-to-1 messaging is permitted (`403` otherwise).
- Messages (`POST /api/radar/messages`) enforce idempotency (`clientMsgId`), rate limiting (`20 msgs / 60s`), block checks, and `sent` / `delivered` / `read` status via SSE.
- Offline messages are queued in `localStorage` (`enqueueOfflineRadarMessage`) and flushed automatically on reconnect.
