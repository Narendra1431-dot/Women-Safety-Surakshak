# SURAKSHAK — Implementation Roadmap

Phased execution plan aligned with Section 16 of the Master Development Prompt. Each phase is implemented, tested (`tsc`, `vitest`, `vite build`), and documented before advancing.

- **Phase 0 — Repository Audit & Development Setup** *(Current)*
  - Complete codebase audit, identify mocks/hardcoded data/security risks, create `docs/` architecture & audit files, create feature branch, verify baseline build & tests.
- **Phase 1 — SOS, Emergency Contacts & Incident Reporting** *(Next in this turn)*
  - Remove hardcoded Mumbai/Ananya/Maa defaults from production SOS flows; allow explicit user profile & contact setup.
  - Upgrade SOS: configurable activation gesture (3-tap / hold / instant), primary & secondary contact selection, duplicate-trigger lock, honest SMS status lifecycle (`draft_requested`, `handoff_opened`, `queued`, `provider_accepted`, `sent`, `delivered`, `failed`, `unknown`), `sms:` & `tel:` handoff with clear web-composer disclosure, SOS event history, retry/failure handling, network & permission status.
  - Upgrade Incident Reporting: unique incident ID, status lifecycle (`draft`, `queued_offline`, `submitted`, `synced`, `under_review`, `acknowledged`, `closed`), edit permitted details, delete with confirmation, optional photo evidence with upload progress, search, category/date filters, detail modal, and offline queue.
  - Backend API endpoints in `server.ts` for `/api/sos/events` and `/api/incidents` with Zod validation and rate limiting.
- **Phase 2 — Safe Check-In & Emergency Escalation** *(Completed for Web + Shared Engine)*
  - Multi-fix GPS accuracy filtering, 5-minute stationary detection, `I AM SAFE` / `I NEED HELP` / `CANCEL / NOT NOW` prompt, configurable repeat reminders, missed check-in tracking, explicit escalation consent, `/api/checkin/sessions` + `/api/checkin/escalations`, and browser background-execution disclosure.
- **Phase 3 — Real Google Maps & Nearby Emergency Services** *(Next)*
  - Integrate `@vis.gl/react-google-maps`, Roadmap/Satellite/Terrain/Hybrid/Traffic/Full-screen/Compass, real GPS marker (no Mumbai fallback), route display & ETA, and separate national helplines from verified facility phone numbers with data-source attribution.
- **Phase 4 — Women Safety Radar & Encrypted Communication**
  - Priority 1 (Internet) -> Priority 2 (LAN/WebSocket) -> Priority 3 (Native BLE GATT) transport manager, ECDH/AES-GCM/HMAC, replay protection, hop limits, store-and-forward, full message lifecycle, share-once vs live-duration sharing.
- **Phase 5 — Community & Moderation**
  - Local / District / State / All India feeds, create/edit/delete own posts, anonymous posting, image attachments, report & moderation queue, verified vs community-submitted labels, pagination, search, and user blocking.
- **Phase 6 — Profile & Information Hub**
  - Full editable profile, primary contact selection, privacy/notification/location preferences, session management, account deletion, data export, and authoritative sourced legal/cyber/transport/first-response info hub.
- **Phase 7 — Four Languages (`te`, `hi`, `mr`, `en`)**
  - Complete Telugu (`te`) localization across UI, validation, SOS/check-in SMS templates, notifications, and automated translation-completeness tests.
- **Phase 8 — SMS History & Consent-Based Audio Recording**
  - Searchable/filterable SMS history with retry and detail view; explicit mic consent modal, visible recording indicator, pause/playback/export/delete, retention policy, and verified storage confirmation.
- **Phase 9 — Offline Database & Cloud Synchronization**
  - IndexedDB offline store + sync queue for Web, SQLite for Android, Firebase Auth + Cloud Firestore with strict security rules and conflict resolution.
- **Phase 10 — Android Integration & Platform Testing**
  - Capacitor / Kotlin native modules (calling, SMS intent, foreground service for Safe Check-in, BLE GATT, SQLite), permission flows, and device testing.
- **Phase 11 — Web Deployment**
  - CI/CD GitHub Actions, environment configuration, Vercel/Netlify deployment readiness, CORS/origin locking, and error reporting.
- **Phase 12 — Android Release Preparation**
  - App ID, signing config (no committed keys), AAB/APK build, Play Store privacy disclosures.
- **Phase 13 — Security Audit & Production Readiness**
  - Full security review, dependency/secret scanning, penetration checklist, and final sign-off.
