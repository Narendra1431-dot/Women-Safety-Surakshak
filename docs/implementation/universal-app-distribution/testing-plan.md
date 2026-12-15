# Testing Plan

- **Automated Unit & Component Tests (`tests/batch5/universal-distribution.test.tsx`)**:
  - Platform detection (`android_browser`, `ios`, `desktop`).
  - HTTPS-only official URL enforcement and share message formatting.
  - Release metadata validation (rejecting `debug`, older `versionCode`, invalid SHA-256, non-HTTPS URLs).
  - Web Share API, `AbortError` cancellation, and clipboard fallback.
  - `ProfileScreen` Share & Download cards and `download` navigation.
  - `DownloadScreen` rendering and localization in `en`, `te`, `hi`, `mr`.
- **Full Regression & Build Pipeline**:
  - `check-i18n.mjs`, `tsc --noEmit`, full `vitest run`, `vite build`, `capacitor sync android`, Gradle `assembleRelease assembleDebug bundleRelease`, `apksigner`, `aapt2`.
