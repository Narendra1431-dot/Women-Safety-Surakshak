# SURAKSHAK — Project Audit

Generated: 2026-12-14  
Repository: `Women-Sasety` (branch `main`, clean working tree at audit start)

## 1. Repository Stack & Tooling

- **Web Frontend**: React 19.0.1, TypeScript 7.0.2, Vite 8.3.0, Tailwind CSS 4.3.3, Zustand 5.1.0, i18next 27.2.12 + react-i18next 18.0.3, Zod 4.6.7, Lucide icons.
- **Backend**: Node.js + Express 4.21.2 (`server.ts`, port 3000) serving Vite dev middleware and `/api/nearby-help`.
- **Testing**: Vitest 5.1.2 + Testing Library + jsdom (10 test files, 76 passing tests at baseline).
- **Android / Mobile Package**: `public/WomenSafety.zip` (Expo Router RN app + Kotlin native BLE/Wi-Fi Aware modules + Swift stubs). No unpacked native `android/` Capacitor or RN project exists at the repository root yet.
- **Firebase Config**: `firebase-applet-config.json` exists in root, but `firebase` SDK is not installed in `package.json` and no Firebase Auth / Firestore integration is wired yet.

## 2. Baseline Verification Results

- `tsc --noEmit` (run via `node ./node_modules/typescript/bin/tsc --noEmit`): **0 errors**.
- `vitest run` (run via `node ./node_modules/vitest/vitest.mjs run`): **10 files, 76 tests passed**.
- `vite build` (run via `node ./node_modules/vite/bin/vite.js build`): **Passed** (`dist/` built).
- Note: On this Windows host, `.bin/*.exe` shims are blocked by Device Guard policy; invoking `node ./node_modules/...` directly succeeds.

## 3. Feature-by-Feature Audit

| Feature | Current State | Gaps & Risks Identified |
|---|---|---|
| **1. SOS Emergency System** | 3-tap & instant SOS button (`HomeScreen.tsx`), 5s countdown (`SOSCountdownOverlay.tsx`), siren (`siren.service.ts`), fake call (`FakeCallOverlays.tsx`), `tel:` call helper (`placeCall`). | `App.tsx` seeds hardcoded demo user (`Ananya Sharma`, `+919876543210`, `Mumbai`) and default contact (`Maa (Primary)`, `+919876543210`). `dispatchSOS` marks `sent: personal.length` without opening `sms:` composer or calling a backend SMS API, and does not track honest SMS delivery states (`draft_requested`, `handoff_opened`, `queued`, `provider_accepted`, `sent`, `delivered`, `failed`, `unknown`). Missing: primary/secondary contact selection, configurable activation gesture, duplicate-trigger lock, retry/failure handling, SOS event history, and `sms:` handoff notice. |
| **2. Instant Incident Reporting** | `IncidentReportScreen` in `SafetyToolsScreens.tsx` creates local `IncidentReport` items in `useSafetyStore` (`localStorage`). | Missing: unique human-readable incident ID, status lifecycle (`draft`, `queued_offline`, `submitted`, `synced`, `under_review`, `acknowledged`, `closed`), edit permitted details, delete with confirmation, optional photo/evidence attachments with upload progress, search, category & date filters, report detail view, offline sync queue, and ownership enforcement. |
| **3. Safe Check-In** | `PHASE 2 IMPLEMENTED (Web + Shared Engine)` | Implemented `checkin.engine.ts` (multi-fix GPS validation, drift-aware 5-min stationary detection), `checkin.adapters.ts` (web active-tab disclosure + Android foreground-service bridge adapter), `CheckInReminderModal` (`I AM SAFE`, `I NEED HELP`, `CANCEL / NOT NOW`), explicit escalation consent, repeat reminders, and `/api/checkin/sessions` + `/api/checkin/escalations`. Remaining: native Android Kotlin foreground service wiring (Phase 10) and durable Firestore/SQLite storage (Phase 9). |
| **4. Real Google Maps** | `MapScreen.tsx` renders a static OpenStreetMap tile image + CSS grid and uses `MAP_FALLBACK_LATITUDE = 19.076` (Mumbai). `server.ts` `/api/nearby-help` injects default helplines (`112`, `108`, `101`, `104`) as facility `phoneNumber` when missing. | Missing: real Google Maps (`@vis.gl/react-google-maps`), Roadmap/Satellite/Terrain/Hybrid views, Traffic layer, full-screen toggle, compass, route display, ETA, and separation of national helplines from actual facility phone numbers. |
| **5. Women Safety Radar** | `RadarScreen.tsx` and `src/services/radar/*` provide AES-GCM/HMAC crypto and routing guard; no fake peers are rendered. | Missing: Priority 1 (Internet relay) -> Priority 2 (LAN/WebSocket) -> Priority 3 (BLE GATT) transport manager, full message lifecycle (`created`..`cancelled`), share-once vs live-duration controls, and explicit browser BLE limitation notice. |
| **6. Community** | `CommunityScreen` in `CommunityAndInfoScreens.tsx` has Local / All India tabs and topic filter. | Defaults `userCity` to `'Mumbai'` (`profile?.city || 'Mumbai'`), uses seeded `INITIAL_COMMUNITY_POSTS` as live feed, lacks State/District feeds, edit/delete own post, image attachments, moderation queue, verified vs community-submitted labels, pagination, and user blocking. |
| **7. Profile & Info Hub** | `ProfileScreen` switches language and signs out; `InfoHubScreen` shows static `LAWS_DATA`, `FAQS_DATA`, `SAFETY_TIPS_DATA`, `NEWS_DATA`. | Cannot edit name, phone, email, photo, city/state, primary contact, privacy/notification prefs, or export/delete account. `LAWS_DATA` lacks authoritative source URLs, jurisdiction, and last-reviewed dates. |
| **8. Four Languages** | `en`, `hi`, `mr` exist in `src/i18n/locales/`. | Missing 4th language: **Telugu — తెలుగు (`te`)** in `Language` type, `LANGUAGE_OPTIONS`, `src/i18n/`, and `sms.utils.ts`. Several UI strings in screens are still hardcoded in English. |
| **9. SMS History & Audio Recording** | `SmsAlertHistoryScreen` lists `smsHistory`; `SilentRecordingScreen` records via `MediaRecorder`. | SMS history lacks status badges, search, date/recipient filters, retry action, and detail view. Audio recording lacks explicit consent screen, pause/resume, playback, export, retention policy, and verified storage confirmation. |
| **10. Local & Cloud DB** | Flat `localStorage` JSON arrays in Zustand stores. | Missing: IndexedDB offline store + persistent sync queue for Web, SQLite for Android, Firebase Auth + Cloud Firestore sync, conflict resolution, backup/restore, and server-side authorization. |

## 4. Duplicate Code, Unused Dependencies & Security Risks

- **Hardcoded Demo Data**: `src/App.tsx` (lines 100, 108-119), `src/stores/auth.store.ts` (lines 38-41), `src/components/screens/CommunityAndInfoScreens.tsx` (line 48), `src/components/screens/ProfileAndSettingsScreens.tsx` (line 64), and `src/constants/config.ts` (`MAP_FALLBACK_LATITUDE/LONGITUDE`, `SOS_PREVIEW_LATITUDE/LONGITUDE`) hardcode `'Ananya Sharma'`, `'+919876543210'`, and `'Mumbai'`.
- **Unused Dependencies**: `@google/genai` is listed in `package.json` but unused in `src/` or `server.ts`.
- **Security & Privacy Risks**:
  - `server.ts` has no Helmet security headers, rate limiting, or auth middleware.
  - `server.ts` `defaultHelpline()` fabricates facility phone numbers by assigning `112`/`108`/`101`/`104` to `phoneNumber` when Google/Overpass has no phone.
  - `localStorage` stores unencrypted user profile, contacts, and incident reports without user-scoped isolation.
  - `firebase-applet-config.json` is committed in repo root (public Firebase web config is normal, but Firestore rules and server-side verification are not yet configured).
