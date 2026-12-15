# Security

- All `/api/community/*` mutations use `resolveAuthenticatedUserId` (`Firebase ID token` verification when configured, `x-user-id` in local/guest dev).
- Never exposes IMEI, IMSI, SIM serial, MAC address, or exact private coordinates in SOS SMS or public Community Feed posts.
- Idempotency on `incidentId` and per-user deduplication on `helpful` / `outdated` / `report`.
