# Bug 5 — Smart Adaptive Battery Management: Verification Report

## Automated Checks (Executed & Passed)

| Check | Command | Result | Details |
|---|---|---|---|
| i18n Parity | `node scripts/check-i18n.mjs` | PASS | `en`, `te`, `hi`, `mr` all OK (`829` keys each, `0` missing, `0` placeholder mismatches) |
| TypeScript | `node ./node_modules/typescript/bin/tsc --noEmit` | PASS | Exit code `0`, 0 errors |
| Vitest Suite | `node ./node_modules/vitest/vitest.mjs run` | PASS | `34` test files passed (`34`), `216` tests passed (`216`) including `tests/batch5/bug5-adaptive-battery.test.ts` (4 tests) |
| Vite Production Build | `node ./node_modules/vite/bin/vite.js build` | PASS | 1783 modules transformed; `dist/index.html` (1.16 kB), `dist/assets/index-DLuLTAZO.css` (68.82 kB), `dist/assets/index-D7cr95OH.js` (1,650.97 kB) |
| Capacitor Android Sync | `node ./node_modules/@capacitor/cli/bin/capacitor sync android` | PASS | Sync finished in `0.096s` |
| Android Gradle Build | `.\gradlew.bat assembleRelease assembleDebug` | PASS | `BUILD SUCCESSFUL in 1m 25s` (146 actionable tasks: 19 executed, 127 up-to-date) |

## APK Artifacts

- **Signed Universal Release APK**: `release-dist/Surakshak-v1.0-universal-release.apk`
  - Size: `5,029,300` bytes
  - SHA-256: `59ea0085ab0105baaba470df5590091e91a936d2f4b1e5f77f76f8c4dd1e0557`
  - Checksum file: `release-dist/Surakshak-v1.0-universal-release.apk.sha256`
- **Debug APK**: `android/app/build/outputs/apk/debug/app-debug.apk`
  - Size: `9,343,045` bytes
  - SHA-256: `9e63e01e1d1c5059d74a585bf9d781bc475ba9e915607533f057f6facc5ac19a`

## Physical Android Device Verification

- **Status**: `PHYSICAL VERIFICATION PENDING`
- **Reason**: `adb devices` reported 0 attached devices in this workstation environment. Live hardware battery drain (mAh), Android Doze/Power Save transitions, and on-device OEM battery behavior have not been executed on a physical phone yet.
