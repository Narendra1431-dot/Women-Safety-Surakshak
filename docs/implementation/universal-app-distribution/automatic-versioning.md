# Automatic Versioning

- `android/app/build.gradle` reads `major`, `minor`, `patch`, and `versionCode` from `version.json` (fixed Groovy `appVersionCode` / `appVersionName` local variable shadowing).
- `scripts/sync-release-metadata.mjs` synchronizes `versionName`, `versionCode`, `apkFileName`, `apkSizeBytes`, `apkSha256`, `aabAvailable`, and `releaseDate` into `src/constants/release.json` and `release-dist/Surakshak-v1.0-universal-release.apk.sha256` after each release build.
- `validateReleaseMetadata()` rejects older `versionCode` values, debug builds, invalid checksums, or non-HTTPS URLs.
