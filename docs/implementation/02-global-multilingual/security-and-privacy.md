# Bug 2: Global Dynamic Multilingual System — Security & Privacy

1. **No PII in Language Preferences**: Only the short ISO language code (`en`, `te`, `hi`, `mr`) is stored in `APP_LANGUAGE` (`localStorage`).
2. **Locale Validation**: `normalizeLanguageCode()` and `isSupportedLanguage()` reject arbitrary/malformed strings and safely fall back to `'en'`.
3. **Offline-First & Zero Third-Party Transmission**: Translations are bundled locally; no user text or language preference is sent to cloud translation services.
4. **Safe Fallbacks**: `fallbackLng: 'en'` ensures missing or corrupted runtime keys never render blank buttons during emergencies.
