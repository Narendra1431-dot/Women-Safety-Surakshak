# Architecture Analysis

- **Single Metadata Source**: `src/constants/release.json` is the canonical release metadata consumed by `share-download.service.ts`, `ProfileScreen`, `DownloadScreen`, and Express (`GET /api/release/latest`).
- **Platform Separation**: `detectClientPlatform()` separates `android_native`, `android_browser`, `ios`, and `desktop`. Android receives the signed Universal APK; iOS is honestly directed to the PWA / Web App (`manifest.webmanifest` + Safari Add to Home Screen) until an Apple App Store IPA is published.
- **Sharing & Download Service**: `src/services/distribution/share-download.service.ts` enforces HTTPS-only public URLs (never `localhost` or `capacitor://`), supports native Android `SurakshakNative.shareText`, Web Share API, WhatsApp/Telegram intents, clipboard fallback, and metadata validation.
