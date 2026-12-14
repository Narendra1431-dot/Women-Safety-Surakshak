# INITIAL AUDIT REPORT — WOMEN SAFETY PLATFORM

Generated: 2026-12-13  
Baseline Backup: `/tmp/women-safety-baseline-backup.tar.gz` (2.7 MB, excluding `node_modules`, `dist`, `.env`)

---

## 1. Environment & Baseline Verification (Pre-Upgrade)

| Check | Result | Notes |
|---|---|---|
| Git Repository Status | `fatal: not a git repository` | Workspace had no `.git` directory; backup tarball created before edits. |
| Dependency Install | Existing `bun.lock` + `node_modules` | Web SPA runs React 19, TypeScript 7, Vite 8.3, Express 4.21, Zustand 5, i18next. |
| Automated Tests (`npm test`) | **10 files / 76 passed** (Vitest) | Note: Prompt summary referenced "125 passed"; actual repo test suite at inspection has 76 web tests + additional tests inside `public/WomenSafety.zip`. |
| TypeScript (`npm run lint`) | **0 errors** | `tsc --noEmit` clean. |
| Production Build (`npm run build`) | **Passed** (790 ms) | Outputs `dist/` bundle (`862.27 kB` main JS chunk). |
| Mobile Source Package | `public/WomenSafety.zip` (375 files) | Contains Expo Router RN app, Kotlin native BLE/Wi-Fi Aware modules, Swift stubs, and 18+ Jest test suites. |
| Firebase Configuration | **MISSING** | `firebase-applet-config.json` and `firebase` SDK are not present in web root; auth currently creates a local hardcoded profile (`Ananya Sharma`). |
| Google Maps Platform | **BLOCKED BY CREDENTIALS** | `VITE_GOOGLE_MAPS_API_KEY` not set; `@vis.gl/react-google-maps` not installed; `.env` `GOOGLE_API_KEY` (`AQ.Ab8RN6...`) returns `401` on `places.googleapis.com`. |

---

## 2. Architecture & Requirement Audit Matrix

| Requirement | Current Status | Root Cause / Technical Findings |
|---|---|---|
| **01. Home Screen SOS (Call + SMS)** | `PARTIALLY IMPLEMENTED` | Has 3-tap SOS button, instant trigger, siren, fake call, and India helpline buttons (`placeCall` via `tel:`). **Missing**: SOS three-dot action (`⋮`) menu, configurable primary SMS/Call recipient selection, `sms:` native composer handoff / server SMS gateway endpoint, honest 5-stage SMS delivery states, duplicate SOS lock/idempotency, and app-owned emergency call log. `App.tsx` seeds a default fake contact (`Maa +919876543210`). |
| **02. Instant Report & Previous Incident History** | `PARTIALLY IMPLEMENTED` | Form exists (`IncidentReportScreen`) and renders local cards below form. **Missing**: photograph/evidence upload, GPS accuracy & report status (`SUBMITTED`, `QUEUED_OFFLINE`, `SYNCED`, `UNDER_REVIEW`, `ACKNOWLEDGED`), unique report ID tracking, search, category/date filters, detail modal, edit/delete permitted fields, Firestore ownership persistence, and offline retry queue. |
| **03. Safe Check-In & Auto Escalation** | `PARTIALLY IMPLEMENTED` | `SafeCheckinScreen` only provides a fixed countdown (`15/30/60/120 min`). **Missing**: continuous 5-minute stationary detection using multi-fix filtered GPS accuracy, popup (`I AM SAFE` / `NEED HELP` / `CANCEL / NOT NOW`), 1-minute repeated reminders tracking reminder count/timestamps, explicit consent configuration, automatic escalation after unresponded timeout, and bounded live-location sharing session controls. |
| **04. Real Google Maps Experience** | `MISSING` / `BROKEN` | `MapScreen.tsx` renders a dark CSS grid with a single static `tile.openstreetmap.org` image and contains `MAP_FALLBACK_LATITUDE = 19.076` (Mumbai) fallback. **Missing**: `@vis.gl/react-google-maps`, Roadmap/Satellite/Terrain/Hybrid modes, Traffic layer, Full-screen mode preserving camera & selected pin, interactive pan/zoom/compass controls, and Google Routes directions display. |
| **05. Nearby Help & Emergency Facilities** | `PARTIALLY IMPLEMENTED` | `/api/nearby-help` exists with Nominatim fallback using real GPS, plus Overpass fallback. **Issues**: `server.ts` injects default helpline phone numbers (`112`, `108`, `101`, `104`) onto place cards even when no facility phone exists; missing clinic/EMS/assistance categories, configurable radius, text search, full place detail drawer, and map marker selection on a real Google Map. |
| **06. Women Safety Radar & Hybrid Mesh** | `PARTIALLY IMPLEMENTED` | Fixed top-right Safety Radar icon on Map header and full-screen `RadarScreen` preserve 5 bottom tabs; AES-GCM & HMAC helpers and `MeshRoutingGuard` exist, and fake participants are properly absent. **Missing**: explicit Priority 1 (Internet reachability verified via server) -> Priority 2 (Wi-Fi / WebSocket local relay) -> Priority 3 (BLE GATT) Transport Manager, full status lifecycle (`CREATED`, `PENDING`, `TRANSMITTING`, `SERVER_ACCEPTED`, `PEER_RECEIVED`, `ACKNOWLEDGED`, `FAILED`, `EXPIRED`, `CANCELLED`), Share Once vs Live Duration location sharing, and verified backend relay/ACK endpoint. |
| **07. Community: Local & All India** | `PARTIALLY IMPLEMENTED` | Has Local vs All India tabs and topic filter, but `CommunityScreen` defaults `userCity` to `'Mumbai'` (`profile?.city || 'Mumbai'`) instead of live GPS reverse-geocoded location hierarchy (Village / Mandal / District / State / Country), uses seeded sample posts (`INITIAL_COMMUNITY_POSTS`), and lacks real-time backend sync, pagination, verification vs community-submission labels, and privacy redaction. |
| **08. Info, Editable Profile & 4 Languages** | `PARTIALLY IMPLEMENTED` | Info hub covers laws/FAQs/tips/news; Profile only switches language and signs out — **cannot edit** name, photo, phone, email, privacy/notification/check-in prefs. **Missing 4th Language**: Only `en`, `hi`, `mr` exist (`te` **Telugu — తెలుగు** is missing). Info lacks cyber/public-transport/first-response/source metadata & CMS updates. |
| **09. SMS History & Recording** | `PARTIALLY IMPLEMENTED` | `SmsAlertHistoryScreen` and `SilentRecordingScreen` exist with `MediaRecorder`. **Missing**: search, date/recipient/status filters, detail view, truthful SMS dispatch states, app-owned emergency call log, explicit microphone recording consent modal before capture, and retention controls. |
| **10. Device-Specific Local DB & Cloud Sync** | `MISSING` | Web app currently persists only flat `localStorage` JSON arrays without SQLite, per-device DB isolation, pending sync queues, conflict resolution, multi-device session revocation, or Firebase Auth / Firestore sync. |
| **Native Android & iOS (`WomenSafety.zip`)** | `IMPLEMENTED` (Unverified on hardware) | Expo RN + Kotlin (`BluetoothTransport.kt`, `WifiAwareTransport.kt`, `MeshModule.kt`, `MeshCrypto.kt`, `MeshRouter.kt`, `EmergencyService.kt`) + Swift (`WomenSafetyMeshModule.swift`, `WomenSafetyNativeModule.swift`) packaged inside `public/WomenSafety.zip`. Needs sync with all Phase 3–14 upgrades and re-export. Emulator/Physical tests not possible inside Linux server container. |

---

## 3. Immediate Next Actions

1. Provision **Firebase** (Auth + Cloud Firestore) via AI Studio setup flow (`firebase_setup`).
2. Provision **Google Maps Platform** key via AI Studio setup flow (`google_maps_setup`).
3. Execute Phases 2–20 sequentially, verifying automated tests, TypeScript checks, ESLint security rules, production build, and live server endpoints after upgrades.
