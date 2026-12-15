# SURAKSHAK — FINAL PRODUCTION READINESS AUDIT

Repository: https://github.com/Narendra1431-dot/Women-Safety-Surakshak
Branch: `feat/surakshak-fakecall-nirbhay-final-fix`

## 1. Prioritized Audit Findings & Fixes

| Priority | Area & Files | Status | Root Cause / Gap | Fix Applied / Remaining |
|---|---|---|---|---|
| **P0 (Critical)** | Auth Headers in Production (`server.ts`, `src/services/cloud/auth-headers.ts`, `radar-sync.service.ts`, `community-feed.service.ts`) | **FIXED** | `server.ts` rejects `x-user-id` in `NODE_ENV=production` without `Authorization: Bearer <token>`, while Radar & Community clients only sent `x-user-id`. | Added `buildAuthorizedHeaders()` attaching `firebaseService.getIdToken()` as `Bearer` token automatically when signed in. |
| **P0 (Critical)** | Privacy Policy & Terms (`src/components/screens/CommunityAndInfoScreens.tsx`, `src/i18n/locales/*.json`) | **FIXED** | No in-app Privacy Policy or Terms of Service screen/card existed (Play Store blocker). | Added localized `legal-privacy-terms-card` in `InfoHubScreen` across `en`, `te`, `hi`, `mr`. |
| **P1 (High)** | Cloudflare Workers Backend (`wrangler.jsonc`, `worker/index.ts`, `docs/deployment/cloudflare-architecture.md`) | **CODE READY; DEPLOY BLOCKED** | Worker lacked `/api/community/posts/:id/interact` and CORS `OPTIONS` preflight; live deploy requires `CLOUDFLARE_API_TOKEN` / `wrangler` login. | Added `/interact` + CORS `OPTIONS` in `worker/index.ts`. Live preview/prod deploy pending Cloudflare auth. |
| **P1 (High)** | Play Store Restricted Permissions (`android/app/src/main/AndroidManifest.xml`) | **DOCUMENTED** | `SEND_SMS`, `CALL_PHONE`, and `ACCESS_BACKGROUND_LOCATION` require Google Play Permissions Declaration Form approval. | Direct Universal APK works as-is; Play Store submission requires completing the Play Console Permissions Declaration or disabling `SEND_SMS`/`CALL_PHONE` in a Play-only flavor. |
| **P2 (Medium)** | Express & Worker In-Memory Stores (`server.ts`, `radar-backend.ts`, `community-backend.ts`, `worker/index.ts`) | **KNOWN LIMITATION** | Presence, messages, SOS events, and community posts are stored in-memory with TTL cleanup. | Single-instance works; multi-instance production requires Firestore/PostgreSQL or Cloudflare Durable Objects/D1. |

## 2. Module Status Summary
- **SOS & Primary/Secondary Contacts (`src/App.tsx`, `contact-automation.service.ts`, `sos-telemetry.ts`, `SurakshakNativePlugin.kt`)**: Non-blocking telemetry, ordered Primary -> Secondary SMS retry & call fallback, accurate `SmsManager` callback tracking, 4-language SOS templates.
- **BLE Discovery & Messaging (`SurakshakNativePlugin.kt`, `radar.store.ts`, `radar-backend.ts`, `RadarScreen.tsx`, `EmergencyAlertPopup.tsx`)**: Primary `ADV_IND` `0x5352` `"SR1|"` manufacturer data + `SCAN_RSP` `WS1|`, backend token mapping, consent-gated 1-to-1 messaging, block/report, SSE emergency popup, live location stop on SOS end.
- **Nearby Help (`location.service.ts`, `MapScreen.tsx`)**: 15-min persistent `localStorage` cache (`<50ms`), 4s parallel fast-path Overpass query, parallel Photon + parallel Nominatim fallback, circuit breaker.
- **Incident Report & Community Feed (`SafetyToolsScreens.tsx`, `CommunityAndInfoScreens.tsx`, `community-backend.ts`)**: Confirmed backend creation before community publish, `incidentId` deduplication, ~1.1 km approximate location privacy, SSE real-time feed, `helpful`/`outdated`/`report` moderation.
- **Battery & Background (`battery-policy.ts`, `battery.store.ts`, `SurakshakNativePlugin.kt`)**: Event-driven `ACTION_BATTERY_CHANGED` / `ACTION_POWER_SAVE_MODE_CHANGED`, centralized thresholds, SOS emergency priority override.
- **Localization**: 100% parity across `en`, `te`, `hi`, `mr` (`check-i18n.mjs`).

## 3. Two-Phone Physical Verification Checklist (Pending Hardware)
1. Install signed `Surakshak-v1.0-universal-release.apk` (`com.surakshak.womensafety`, v1.0.3 / versionCode 4) on two Android 8.0+ phones (e.g., Redmi/Xiaomi + Samsung/Pixel).
2. Grant Location, Nearby Devices (Bluetooth), Notifications, Phone, and SMS permissions.
3. Verify Nearby Help loads first useful places within 5 seconds on cellular/Wi-Fi.
4. Sign into two separate Surakshak accounts; open BLE Radar on both; confirm mutual discovery under **Nearby Surakshak Users** while generic BLE devices stay under **Other Bluetooth Devices**.
5. Send connection request -> Accept -> exchange chat messages -> verify `Sent` / `Delivered`.
6. Trigger SOS on Phone A: verify Primary SMS, Secondary SMS/call fallback, Phone B `EmergencyAlertPopup` + privacy-safe lock-screen notification, `View Location`, `I Can Help` acknowledgment, and location sharing stop on SOS cancel.
7. Submit an Incident Report with community consent on Phone A; verify it appears immediately at the top of Phone B's Community Feed with approximate area (~1 km) and without private media.
8. Verify upgrade install over previous version preserves contacts, settings, and local data.
