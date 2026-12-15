# GitHub Release Integration

- Added `.github/workflows/release-android.yml` triggered on `v*.*.*` tags or `workflow_dispatch`.
- The workflow checks i18n, TypeScript, Vitest, Vite build, and Capacitor sync, decodes the release keystore from GitHub Secrets (`SURAKSHAK_KEYSTORE_BASE64`), runs `./gradlew assembleRelease bundleRelease`, verifies the APK with `apksigner`, generates `.sha256`, and publishes the release assets to `https://github.com/Narendra1431-dot/Women-Sasety/releases`.
- No signing keys, passwords, or secrets are committed to Git.
