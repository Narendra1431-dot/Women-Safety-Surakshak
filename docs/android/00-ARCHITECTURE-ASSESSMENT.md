# Stage 1 — Architecture Assessment (Android delivery)

Date: 2026-12-14
Branch: `feat/phase-2-safe-checkin`

## What actually exists (verified, not assumed)

### A1. Main project — `Women-Sasety` (Vite + React 19 + Capacitor 9)

| Fact | Evidence |
| --- | --- |
| Builds a real APK today | `android/app/build/outputs/apk/debug/app-debug.apk` (7,650,096 bytes), `applicationId=com.surakshak.womensafety`, minSdk 26, targetSdk 37 |
| 93 automated tests pass | `vitest run` → `Test Files 14 passed`, `Tests 93 passed` |
| Zero TypeScript errors | `tsc --noEmit` → clean |
| Real native Android code | `SafeCheckinForegroundService.kt`, `SafeCheckinActionReceiver.kt`, `SurakshakNativePlugin.kt` (dialer, SMS composer, location, permissions, battery, BT status, Keystore), `SurakshakKeystore.kt` |
| Phase 1 + Phase 2 logic | `src/stores/safety.store.ts`, `src/stores/sos.store.ts`, `src/services/checkin/checkin.engine.ts`, `src/services/checkin/checkin.adapters.ts` |
| 3 languages (en/hi/mr) | `src/i18n/locales/*.json` — **no Telugu** |
| Map | OpenStreetMap raster tiles + Overpass API in `MapScreen.tsx` |
| Data layer | Local-first; **no Firebase**, no cloud sync, no auth |
| SMS | Composer handoff (`sms:` / plugin) — honest "draft opened", never claims delivery |
| UI | React DOM + Tailwind inside Capacitor WebView |

### A2. ZIP mobile app — `extracted/WomenSafety` (Expo SDK 57 / RN 0.86)

| Fact | Evidence |
| --- | --- |
| Dependencies install | 879 packages resolved by Yarn 4.18 with committed release; Expo config validates |
| Far richer feature set | 40+ routes (onboarding/OTP, community, map, radar, safe-journey, disguise, recordings, laws/news) + ~130 source modules + ~120 test files |
| Real Expo modules | `women-safety-native` (SMS, call, siren, fake-call alarm, secure screen) and `women-safety-mesh` (BLE GATT + Wi-Fi Aware, AES-GCM + replay protection, foreground mesh service) — genuine Kotlin |
| **Blocked on Firebase** | `src/config/firebase.ts` calls `getApp()` at module load; **no `google-services.json` exists** (not in ZIP, not in main repo). `@react-native-firebase` native init requires it or the app crashes at startup. |
| Requires network credentials | `src/config/env.ts` throws at startup unless `ONESIGNAL_APP_ID`, `MIXPANEL_TOKEN`, `SENTRY_DSN`, Maps keys are set |
| **No Telugu** | `SUPPORTED_LANGUAGES = ['en','hi','mr']` only |
| Gradle weight | `@sentry/react-native` + OneSignal plugin + Firebase native SDKs + RNFirebase + 40 Expo modules; first-build risk from zero (no `android/` dir, no prior build evidence) |
| `modules/women-safety-native/android/build.gradle` | uses `lintOptions` (removed in AGP 9) — will need a fix on Gradle 9 / AGP 9 |

## Decision: **Option B — Capacitor + the existing Vite app**

### Why not Option A (Expo ZIP)

Option A is the larger codebase, but delivering it requires material the environment
does not have:

1. **A Firebase project + `google-services.json`.** Without it the app cannot start;
   it is a hard blocker, not a warning.
2. **OneSignal / Mixpanel / Sentry accounts + keys**, enforced by `src/config/env.ts`
   at startup.
3. **A from-scratch Gradle 9 / AGP 9 native build** of 40+ modules with no prior
   successful build anywhere in the repo — highest risk of the whole task.

The user's stated priority is "a genuinely installable and tested APK". Option A moves
the critical path onto assets and third-party accounts the user would have to obtain,
and the APK would still not launch until they did.

### Why Option B

- The toolchain is **already proven**: an APK from this exact project exists, and
  native Kotlin (foreground service, location, SMS/dialer, Keystore) is **already written**.
- Phase 1 and Phase 2 — the only work described as complete — are in **this** codebase,
  so the APK ships the requested functionality as built and tested (93 tests).
- No external account is needed to install and use the app.

### Trade-offs accepted (documented honestly, not hidden)

| Requested | Option B status |
| --- | --- |
| Native Google Maps | OSM tiles now; Google Maps is a key-gated swap (documented) |
| Firebase Auth / Firestore / cloud backup / multi-device | **Not present.** Local-first only. Adding it changes the security model and needs a Firebase project. |
| Telugu | **Missing in both** codebases; must be added |
| Community / Radar mesh real-device testing | Radar BLE exists as a status/UI layer; mesh relay needs the Expo module and real devices |

## Consequence for the deliverable

The APK will be **real** (native service, native permissions, real location, real SMS
composer, local encrypted storage) and **installable today**, but it will not contain
features that cannot exist without credentials (cloud sync/community backend) or
hardware rigor (mesh test claim). These are listed as known limitations rather than
faked.

## What stays untouched

- All existing commits, the Phase 1/2 branch, and every file in `Women-Sasety`.
- `extracted/WomenSafety` is kept intact as the reference for the richer feature set so
  features can be ported later without discarding it.
