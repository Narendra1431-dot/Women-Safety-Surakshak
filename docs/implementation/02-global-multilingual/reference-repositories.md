# Bug 2: Global Dynamic Multilingual System — Reference Repositories

| Reference | URL | License | Relevance | Adopted / Adapted / Rejected & Why |
|---|---|---|---|---|
| **i18next** | `https://github.com/i18next/i18next` | MIT | Core translation engine, `changeLanguage`, `fallbackLng` | **Already installed (`i18next`)**; adopted `changeLanguage` + `fallbackLng: 'en'` + centralized `resolveInitialLanguage()`. |
| **react-i18next** | `https://github.com/i18next/react-i18next` | MIT | React `useTranslation()` reactive re-renders | **Already installed (`react-i18next`)**; adapted `useSuspense: false` for instant offline-bundled APK rendering. |
| **i18next-browser-languageDetector** | `https://github.com/i18next/i18next-browser-languageDetector` | MIT | `localStorage` + `navigator.language` detection order | **Pattern adapted without extra dependency**: `resolveInitialLanguage()` checks `APP_LANGUAGE` -> `USER_PROFILE_CACHE` -> `navigator.language` -> `'en'`. |
| **i18next-http-backend** | `https://github.com/i18next/i18next-http-backend` | MIT | Remote lazy-loading of locale JSON | **Rejected for APK**: Surakshak is offline-first; bundling `en/te/hi/mr.json` in Vite guarantees zero network failures in emergencies. |
| **i18next-cli** | `https://github.com/i18next/i18next-cli` | MIT | Key extraction & completeness checks | **Pattern adapted via `scripts/check-i18n.mjs`**: Zero-dependency Node script verifying key parity, JSON validity, and `{{placeholder}}` consistency. |
| **i18next / react-i18next Docs** | `https://www.i18next.com/` & `https://react.i18next.com/` | MIT | Best practices for interpolation, fallback, HTML `lang`/`dir` | **Adopted**: `document.documentElement.lang` & `dir` sync inside `changeLanguage()`. |
