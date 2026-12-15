# Root Cause Analysis

1. **Missing centralized release metadata**: Version, APK size, SHA-256 checksum, and download URLs were not stored in a single source shared by the app, website, and Express backend.
2. **No `/download` route or UI**: `AppRoute` lacked `'download'` and `ProfileScreen` lacked dedicated **Share Surakshak** and **Download Surakshak** cards.
3. **No backend release endpoints**: `server.ts` did not expose `/api/release/latest` or `/api/download/latest.apk`.
4. **Build versioning mismatch**: `android/app/build.gradle` had a Groovy variable-shadowing issue on `versionCode` when reading `version.json`, and `release.json` needed an automated post-build sync script (`scripts/sync-release-metadata.mjs`).
