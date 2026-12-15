# Cloudflare Workers & Express Deployment Architecture

## 1. Static Assets + Worker API (`wrangler.jsonc` + `worker/index.ts`)
- **Static SPA**: Vite outputs `dist/`, served via Cloudflare Workers Static Assets (`ASSETS` binding with `single-page-application` fallback).
- **Worker API Adapter (`worker/index.ts`)**:
  - `GET /api/health`: Runtime status & secret configuration flags (never returns secret values).
  - `GET /api/nearby-help`: Calls Google Places API v1 when `GOOGLE_API_KEY` Worker secret is set, falling back to Overpass API.
  - `GET /api/release/latest`: Serves centralized release metadata (`src/constants/release.json`).
  - `GET/POST /api/community/posts` & `GET /api/community/stream`: Community posts + SSE stream (`TransformStream`). Note: Worker isolate memory is ephemeral across isolates; for multi-region persistence, bind Cloudflare Durable Objects / D1 or route `VITE_API_BASE_URL` to the hosted Node.js Express server.

## 2. Services Requiring Separately Hosted Node.js Express (`server.ts`)
- `firebase-admin` ID token verification (`firebase-admin/auth`) and FCM multicast push (`firebase-admin/messaging`).
- Multi-user persistent Radar presence/connections/messaging/SOS (`src/services/radar/radar-backend.ts`) and `/api/incidents` / `/api/sos/events` / `/api/checkin/*` until migrated to Durable Objects + D1.

## 3. Secrets Configuration (Never Frontend `VITE_*`)
```bash
wrangler secret put GOOGLE_API_KEY
wrangler secret put GEMINI_API_KEY
```

## 4. Preview-First Deployment Commands
```bash
npm run build
npx wrangler deploy --env preview
# Verify /api/health, /api/nearby-help, /api/community/posts, /api/community/stream on preview URL
npx wrangler deploy
```
