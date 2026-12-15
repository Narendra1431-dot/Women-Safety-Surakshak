# Surakshak — Persistent Storage Migration (Cloudflare D1)

Status: **CODE READY — ACTIVATION PENDING CLOUDFLARE CREDENTIALS**

## 1. What was in-memory (before)

| Store | Location | Data | Risk |
| --- | --- | --- | --- |
| `communityPosts[]`, `seenIncidentIds` | `worker/index.ts` | Community feed posts, incident dedupe | Lost on every isolate restart / deploy; invisible across isolates |
| `sosEventsStore[]`, `incidentsStore`, `checkinSessionsStore`, `checkinEscalationsStore` | `server.ts` (Express) | SOS telemetry, incident reports, check-in state | Lost on Node process restart |
| `presenceByUser`, `connections`, `messagesByConv`, `seenClientMsgIds`, `blockedPairs`, `reports`, `sosEvents` | `src/services/radar/radar-backend.ts` | Radar presence, BLE connections, chat messages | In-process only |
| `communityPosts[]`, `sseWriters` | `worker/index.ts` | SSE subscribers | Ephemeral by design (acceptable) |

## 2. Design (implemented for the Worker)

- **Cloudflare D1** (SQLite) binds as `DB` in `wrangler.jsonc`.
- Schema: `worker/schema.sql` — `community_posts` + `community_incident_dedupe`.
- `worker/index.ts` selects a store at request time:
  - `DB` binding present → durable D1 store.
  - Binding absent → previous in-memory store (unchanged behavior; zero-risk fallback).
- `/api/health` now reports `persistentStorage: "d1" | "in-memory"` so you can verify activation.
- **Privacy preserved**: posts store only pseudonymous `author_id`, approximate ~1 km location string, no GPS coordinates, no media. Anonymous posts never store a real user id. Data ownership unchanged — Firebase Bearer verification remains on the Express path; the Worker community endpoints remain public-read/write with moderation counters exactly as before.
- **No live data touched**: no production deploy performed; in-memory fallback means the existing preview/dev behavior is byte-identical until the D1 binding is activated.

## 3. SOS / Radar / Check-in (Express) — next step

`server.ts` stores remain in-memory by design in this change. Recommended path (not yet implemented):

1. SOS events & incidents → D1 via a small `wrangler`-deployed worker, or Firestore (Firebase Admin already integrated) keyed by verified `uid`.
2. Radar realtime presence/messages → Durable Objects (one DO per conversation/presence shard) with D1 for history.

## 4. Migration steps (when credentials are available)

```bash
# 1. Create the database
npx wrangler d1 create surakshak-db
# → copy the returned database_id into wrangler.jsonc ("database_id")

# 2. Apply schema (remote)
npx wrangler d1 execute surakshak-db --remote --file=worker/schema.sql

# 3. Deploy to PREVIEW and verify
npm run build
npx wrangler deploy --env preview   # or your preview workflow
curl https://<preview-url>/api/health        # expect persistentStorage: "d1"
curl -X POST https://<preview-url>/api/community/posts -H 'Content-Type: application/json' \
  -d '{"content":"migration smoke test"}'
curl https://<preview-url>/api/community/posts  # post must survive; restart worker and re-check

# 4. Backfill (optional): in-memory data is NOT migrated automatically — it is ephemeral
#    and unrecoverable after restarts. There is no production dataset to migrate yet;
#    the first durable write starts a fresh, correct history.
```

## 5. Rollback steps

1. Remove the `"d1_databases"` block from `wrangler.jsonc` (or comment it out).
2. Redeploy. `/api/health` will report `persistentStorage: "in-memory"`.
3. D1 data is retained in Cloudflare (not deleted by redeploy); to destroy it explicitly:
   `npx wrangler d1 delete surakshak-db` (requires explicit confirmation; do NOT run against production data without approval).

## 6. Cost / limits note

D1 free tier: 5 GB storage, 5M rows read/day — far above Surakshak's current community-feed volume. Rate limiting (`rateBuckets`) intentionally stays in-memory: losing a rate-limit counter on restart is harmless and avoids a D1 write on every request.

## 7. Backup, recovery & rollback

- **Backups**: `npx wrangler d1 export surakshak-db --remote --output=backup-YYYYMMDD.sql` (run on a schedule, e.g. weekly). D1 also supports time-travel restore via the Cloudflare dashboard (30 days).
- **Recovery**: restore by re-applying the export: `npx wrangler d1 execute surakshak-db --remote --file=backup-YYYYMMDD.sql`. The schema uses `CREATE TABLE IF NOT EXISTS` / `INSERT` semantics so re-running is idempotent for the schema, but re-running a full data export can duplicate post rows (no unique constraint on `content`) — verify counts after a restore.
- **Rollback of the D1 activation itself**: remove the `d1_databases` block (per env) from `wrangler.jsonc` and redeploy; the worker degrades to in-memory. No data is deleted.
- **Preview/prod separation**: `wrangler.jsonc` now defines an `env.preview` with its own D1 database (`surakshak-db-preview`). Production (`surakshak-db`) must never be attached to the preview deployment.
- **Not yet activated**: both `database_id` values are placeholders (`REPLACE_WITH_*`). Persistence is NOT active and nothing has been verified against a real database; `/api/health` reports `persistentStorage: "in-memory"` until the binding is real and the schema applied.
