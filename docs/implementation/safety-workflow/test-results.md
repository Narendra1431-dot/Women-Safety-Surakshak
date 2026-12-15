# Test Results

| Check | Result | Details |
|---|---|---|
| `node scripts/check-i18n.mjs` | PASS | `en`, `te`, `hi`, `mr`: `886` keys each, `0` missing |
| `node ./node_modules/typescript/bin/tsc --noEmit` | PASS | Exit code `0` |
| `node ./node_modules/vitest/vitest.mjs run` | PASS | `38` files passed (`38`), `233` tests passed (`233`) |
| `node ./node_modules/vite/bin/vite.js build` | PASS | 1791 modules transformed (`dist/assets/index-B2RiqRUo.js` 1,733.22 kB) |
| `capacitor sync android` | PASS | Sync finished in `0.162s` |
| Gradle `assembleRelease assembleDebug` | PASS | `BUILD SUCCESSFUL in 50s` |

- **Signed Universal Release APK**: `release-dist/Surakshak-v1.0-universal-release.apk` (`5,050,579` bytes, SHA-256 `bce5d2e60a4d3cfcfd3772ff38b415b3969e31c075d90a41370ffe6fd94b9325`)
- **Debug APK**: `android/app/build/outputs/apk/debug/app-debug.apk` (`9,349,345` bytes, SHA-256 `f09fe059671061b5d927ed7912916a3e1a943236aa0f4d2621c529e840c176a6`)
