# Android Device Compatibility

- **Application ID**: `com.surakshak.womensafety`
- **minSdkVersion**: `26` (Android 8.0 Oreo) — required by Capacitor 9 and AndroidX dependencies; not artificially lowered.
- **targetSdkVersion**: `35` (Android 15), **compileSdkVersion**: `37`.
- **CPU Architectures**: Inspection of `release-dist/Surakshak-v1.0-universal-release.apk` confirms **0 native `.so` JNI libraries**. Surakshak is pure Kotlin/Java + Capacitor WebView, so a single Universal APK/AAB runs natively on `arm64-v8a`, `armeabi-v7a`, `x86_64`, and `x86`.
- **Manufacturer Compatibility**: Standard Android v2 + v3 APK signing, `splits.abi.enable = false`, and `minSdk 26` support Samsung, Xiaomi, Redmi, POCO, Vivo, Oppo, Realme, OnePlus, Motorola, Google Pixel, and Nothing Phone on Android 8.0+. Physical verification across these OEMs remains pending until devices are attached.
