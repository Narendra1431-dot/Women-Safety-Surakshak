# Bug 2: Global Dynamic Multilingual System — Integration Plan

1. Extend `src/constants/languages.ts` with `bcp47`, `direction`, `SUPPORTED_LANGUAGE_CODES`, `isSupportedLanguage`, `normalizeLanguageCode`, and `getLanguageBcp47`.
2. Update `src/i18n/index.ts` with `resolveInitialLanguage()` (saved manual choice first, device language fallback only when unset) and TTS cancellation inside `changeLanguage()`.
3. Wire `FakeCallOverlays.tsx` `toggleLanguage` to global `changeLanguage()` so Fake Call and Global Settings never diverge.
4. Add 20 `ui.nearby*` keys to `en.json`, `te.json`, `hi.json`, `mr.json` and bind them in `MapScreen.tsx`.
5. Add `scripts/check-i18n.mjs` and expand `tests/utils/i18n.test.ts`.
6. Run `node scripts/check-i18n.mjs`, `tsc --noEmit`, full `vitest run`, `vite build`, `cap sync android`, and Gradle `assembleRelease assembleDebug`.
