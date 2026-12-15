# Bug 2: Global Dynamic Multilingual System — Files Modified

| File | Previous Behavior | New Behavior |
|---|---|---|
| `src/constants/languages.ts` | Only `code`, `flag`, `native`, `englishName` | Added `bcp47`, `direction`, `SUPPORTED_LANGUAGE_CODES`, `isSupportedLanguage`, `normalizeLanguageCode`, `getLanguageBcp47`. |
| `src/i18n/index.ts` | Defaulted straight to `'en'` when `APP_LANGUAGE` unset; did not cancel TTS on switch. | `resolveInitialLanguage()` checks saved preference -> profile cache -> device language -> `'en'`; `changeLanguage()` validates locale, updates `lang`/`dir`, cancels obsolete TTS. |
| `src/components/features/emergency/FakeCallOverlays.tsx` | `toggleLanguage` only updated local state. | `toggleLanguage` also calls global `changeLanguage(nextLang)` so Fake Call stays synchronized with Global Settings. |
| `src/components/screens/MapScreen.tsx` | Hardcoded English strings in Nearby Locations UI. | Uses `t('ui.nearby...')` keys across header, GPS pill, search, filters, empty/error states, and action buttons. |
| `src/i18n/locales/{en,te,hi,mr}.json` | Missing `ui.nearby*` keys. | Added 20 `ui.nearby*` keys in English, Telugu, Hindi, and Marathi. |
| `scripts/check-i18n.mjs` | None | Added zero-dependency JSON, key-parity, and placeholder-parity validator script. |
| `tests/utils/i18n.test.ts` | Key parity & non-empty checks only. | Added placeholder parity, `changeLanguage` cycle (`en->te->hi->mr->en`), TTS cancellation, invalid locale fallback, and startup detection tests. |
