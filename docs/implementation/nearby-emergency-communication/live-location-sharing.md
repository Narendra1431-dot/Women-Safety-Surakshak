# Live Location Sharing

- `POST /api/radar/sos/:id/location` and `GET /api/radar/sos/:id/location` share coordinates ONLY while `sos.status === 'active'` and only with authorized SOS recipients (`403` for unauthorized callers).
- Labels location honestly as `fresh` (`Fresh GPS`), `last_known` (`Last Known`), or `unavailable`.
- `POST /api/radar/sos/:id/end` (invoked on SOS cancel/end) sets `locationSharingActive = false` and emits `sos_ended` via SSE; subsequent location reads return `410 Gone`.
