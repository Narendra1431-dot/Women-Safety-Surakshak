# iOS Distribution Design

- An Android APK cannot be installed on iOS.
- Surakshak's native Kotlin plugin (`SurakshakNativePlugin.kt`) handles direct SMS, `ACTION_CALL`, BLE GATT, and `BatteryManager`, which do not yet have Swift/iOS native plugin implementations or an `ios/` Xcode project in this Windows workspace.
- Therefore, iOS users are honestly served via the **Official Web App / PWA** (`public/manifest.webmanifest` + Apple touch icon and `apple-mobile-web-app-capable` meta tags in `index.html`), with `iosAppStoreUrl: null` and `iosStatus: "pwa_available"` in `release.json`.
