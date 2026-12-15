# Bug 01: Fake Call — Verification Report

## Automated Checks
- **TypeScript (`node ./node_modules/typescript/bin/tsc --noEmit`)**: PASSED (0 errors)
- **Vitest (`node ./node_modules/vitest/vitest.mjs run`)**: **33 test files passed, 204 tests passed** (including all 7 tests in `tests/batch5/bug21-fakecall-conversation.test.tsx` and all 8 tests in `tests/batch5/bug18-fakecall-ringtone.test.tsx`)
- **Vite Production Build (`node ./node_modules/vite/bin/vite.js build`)**: PASSED
- **Capacitor Android Sync (`node ./node_modules/@capacitor/cli/bin/capacitor sync android`)**: PASSED
- **Gradle (`.\gradlew.bat assembleRelease assembleDebug`)**: `BUILD SUCCESSFUL in 1m 15s`

## Built APKs
- **Release APK**:
  - Path: `release-dist/Surakshak-v1.0-universal-release.apk` (`android/app/build/outputs/apk/release/app-release.apk`)
  - Size: `5,021,072` bytes
  - SHA-256: `37c0a13f3b0b928cc927af9c9902b523686b677db6d50c86d53a6a3c988d2906`
- **Debug APK**:
  - Path: `android/app/build/outputs/apk/debug/app-debug.apk`
  - Size: `9,335,228` bytes
  - SHA-256: `821260ce7d670188a73aacabeee5d1df32bdf38ca0f28b0cdd07e9339a836bb2`

## Physical Android Testing Status
- **NOT TESTED** (`adb devices` showed 0 attached devices in this environment).
- Pending on physical Android device: Male/Female TTS voice pronunciation across `en`/`te`/`hi`/`mr`, live `SpeechRecognizer` mic turns, and online `/api/fakecall/reply` vs airplane-mode offline fallback.
