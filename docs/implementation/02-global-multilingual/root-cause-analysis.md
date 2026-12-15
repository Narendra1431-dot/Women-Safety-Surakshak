# Bug 2: Global Dynamic Multilingual System — Root Cause Analysis

| # | Issue | Root Cause | File / Symbol | Minimal Fix |
|---|---|---|---|---|
| 1 | No centralized locale metadata | `LANGUAGE_OPTIONS` lacked `bcp47`, `direction`, `isSupportedLanguage`, `normalizeLanguageCode`. | `src/constants/languages.ts`, `src/i18n/index.ts` | Extend `LANGUAGE_OPTIONS` with `bcp47` & `direction` and export validation/normalization helpers. |
| 2 | No initial device-language fallback | `getSavedLanguage()` skipped `USER_PROFILE_CACHE` and `navigator.language` when `APP_LANGUAGE` was unset. | `src/i18n/index.ts` (`resolveInitialLanguage`) | Check `APP_LANGUAGE` -> `USER_PROFILE_CACHE.language` -> `navigator.languages[0]` -> `'en'`. |
| 3 | Stale TTS continues after language change | `changeLanguage()` did not stop active/queued TTS. | `src/i18n/index.ts` (`changeLanguage`) | Cancel `SurakshakNative.stopSpeaking()` / `window.speechSynthesis.cancel()` inside `changeLanguage()`. |
| 4 | Fake Call mid-call language drifted from Global Settings | `IncomingCallOverlay.toggleLanguage` only updated local state. | `src/components/features/emergency/FakeCallOverlays.tsx` (`toggleLanguage`) | Invoke global `changeLanguage(nextLang)` from `toggleLanguage`. |
| 5 | Nearby Locations UI hardcoded in English | `MapScreen.tsx` rendered literal English strings instead of `t('ui.nearby...')`. | `src/components/screens/MapScreen.tsx`, `src/i18n/locales/{en,te,hi,mr}.json` | Add 20 `ui.nearby*` keys in all 4 locales and bind them in `MapScreen.tsx`. |
