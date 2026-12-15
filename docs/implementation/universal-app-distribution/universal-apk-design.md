# Universal APK Design

- `android/app/build.gradle` sets `splits { abi { enable false } }`, producing a single universal `app-release.apk` (`5,040,484` bytes, `v1.0.3`, `versionCode 4`).
- Verified with `apksigner`: APK Signature Scheme v2 (`true`) and v3 (`true`), RSA-2048 certificate (`CN=Surakshak Safety, OU=Mobile, O=Surakshak, L=Hyderabad, ST=Telangana, C=IN`).
- Verified with `aapt2 dump badging`: `package: name='com.surakshak.womensafety' versionCode='4' versionName='1.0.3'`, `minSdkVersion:'26'`, `targetSdkVersion:'35'`.
- Google Play distribution is separated via `.\gradlew.bat bundleRelease` producing `app-release.aab` (`5,500,329` bytes).
