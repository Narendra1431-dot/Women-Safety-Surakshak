# Bug 2: Global Dynamic Multilingual System — Problem Analysis

## Objective
Establish one centralized, global, dynamic language source of truth for **Surakshak** supporting **English (`en`)**, **Telugu (`te`)**, **Hindi (`hi`)**, and **Marathi (`mr`)**, while keeping the architecture future-ready for additional languages without rewriting individual screens.

## Audit Findings
1. **Fragmented Language Metadata**: Language codes and BCP-47 mappings (`en-IN`, `te-IN`, `hi-IN`, `mr-IN`) were duplicated across `src/i18n/index.ts`, `src/constants/languages.ts`, `src/components/features/emergency/FakeCallOverlays.tsx`, and `src/services/notifications/voice-notification.service.ts`.
2. **Missing Startup Device-Language Detection & Validation**: `getSavedLanguage()` in `src/i18n/index.ts` returned `'en'` immediately when no saved preference existed, and `changeLanguage()` did not normalize/validate unknown locale strings.
3. **Obsolete Queued Speech Not Cancelled on Language Switch**: Switching languages in `changeLanguage()` did not cancel pending TTS utterances on Android (`SurakshakNative.stopSpeaking()`) or Web (`speechSynthesis.cancel()`).
4. **Fake Call In-Call Language Drift**: Clicking `Lang` inside `IncomingCallOverlay` updated only local React state instead of updating global `i18next` via `changeLanguage()`.
5. **Hardcoded English Strings in Nearby Locations (`MapScreen.tsx`)**: Nearby Locations header, GPS status pill, search placeholder, refresh button, result count, category `"All"`, empty/error states, and `"Phone number unavailable"` / `"GET DIRECTIONS (LIVE LOCATION)"` / `"SAVE"` were hardcoded in English.
