# Architecture Design

- **Single Backend Architecture**: Extended existing Express + `firebase-admin` server (`src/services/radar/radar-backend.ts` mounted at `/api/radar` in `server.ts`) with REST + Server-Sent Events (`GET /api/radar/stream`) instead of adding overlapping Socket.IO or Supabase stacks.
- **Dual-Channel SOS Delivery**:
  - **Channel A**: Non-blocking authenticated backend SOS broadcast (`POST /api/radar/sos`) delivering in-app emergency messages, SSE popups, and optional FCM push to eligible nearby/connected Surakshak users.
  - **Channel B**: Existing emergency-contact SMS (`sendDirectSms` / composer fallback) and primary contact call preserved without delay.
