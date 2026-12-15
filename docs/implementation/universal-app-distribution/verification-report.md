# Verification Report

| Check | Result | Details |
|---|---|---|
| `node scripts/check-i18n.mjs` | PASS | `en`, `te`, `hi`, `mr`: `860` keys each, `0` missing |
| `node ./node_modules/typescript/bin/tsc --noEmit` | PASS | Exit code `0` |
| `node ./node_modules/vitest/vitest.mjs run` | PASS | `36` files passed (`36`), `227` tests passed (`227`) |
| `node ./node_modules/vite/bin/vite.js build` | PASS | 1787 modules transformed (`dist/assets/index-D5gcT7P8.js` 1,690.63 kB) |
| `capacitor sync android` | PASS | Sync finished in `0.109s` |
| Gradle `assembleRelease assembleDebug bundleRelease` | PASS | `BUILD SUCCESSFUL in 1m 7s` |
| `apksigner verify --verbose` | PASS | APK Signature Scheme v2 (`true`) & v3 (`true`) |
| `aapt2 dump badging` | PASS | `com.surakshak.womensafety`, `versionName='1.0.3'`, `versionCode='4'`, `minSdkVersion:'26'`, `targetSdkVersion:'35'` |

- **Signed Universal Release APK**: `release-dist/Surakshak-v1.0-universal-release.apk` (`5,040,484` bytes, SHA-256 `4e99a8c65eb17d475a13d76203f40d71b39fb4050429dadabdcf030e6b5f48c7`)
- **Signed Google Play AAB**: `android/app/build/outputs/bundle/release/app-release.aab` (`5,500,329` bytes, SHA-256 `22c448604e5cb66b9523c910c199258450a744bcffadf4dd0e1f642a2bdcd07e`)
- **Debug APK**: `android/app/build/outputs/apk/debug/app-debug.apk` (`8,807,720` bytes, SHA-256 `9a54db46452630d16a50b3df59b76d30feac5a6a86c083ce436df39bbc0262e4`)
- **Physical Device Status**: `PHYSICAL VERIFICATION PENDING` (`adb devices`: 0 devices attached).
