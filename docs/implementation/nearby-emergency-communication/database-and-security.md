# Database and Security

- `RadarBackendState` models `presenceByUser` (15-min TTL), `connections`, `messagesByConv`, `seenClientMsgIds`, `rateLimitBuckets`, `blockedPairs`, `reports`, `pushTokensByUser`, `sosEvents` (2-hr TTL), and `sseClientsByUser`.
- All `/api/radar/*` routes use `resolveAuthenticatedUserId` (`Firebase ID token` verification when configured, `x-user-id` in local/guest dev).
- No service-role keys are exposed in the mobile app.
