# Bug 2: Global Dynamic Multilingual System — Architecture Analysis

## Single Source of Truth
```
Global Settings (SafetySettingsScreen) / FakeCall toggleLanguage
   │
   ▼  changeLanguage(lang)  [src/i18n/index.ts]
   ├── normalizeLanguageCode(lang) -> 'en' | 'te' | 'hi' | 'mr'
   ├── Persist to localStorage (APP_LANGUAGE & USER_PROFILE_CACHE)
   ├── Update document.documentElement.lang & dir
   ├── Cancel obsolete TTS (SurakshakNative.stopSpeaking / speechSynthesis.cancel)
   └── i18n.changeLanguage(normalized) -> React useTranslation() re-renders ALL screens
```

## Future Language Expansion
To add a new language (e.g., Tamil `ta` or Kannada `kn`):
1. Add its `LanguageOption` entry (`code`, `flag`, `native`, `englishName`, `bcp47`, `direction`) to `LANGUAGE_OPTIONS` in `src/constants/languages.ts`.
2. Add `src/i18n/locales/<code>.json` and register it in `src/i18n/index.ts` and `scripts/check-i18n.mjs`.
3. Add voice script entries in `voice-notification.service.ts` and `fakecall.conversation.ts`.
4. Run `node scripts/check-i18n.mjs` and `vitest run`.
