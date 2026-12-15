# Reference Repositories

- **Android Bluetooth LE / Advertise / Scan / Permissions** (`developer.android.com/develop/connectivity/bluetooth/ble`): Official Android `BluetoothLeAdvertiser`, `BluetoothLeScanner`, `ScanSettings.MATCH_MODE_AGGRESSIVE`, and Android 12+ `BLUETOOTH_SCAN`/`BLUETOOTH_ADVERTISE`/`BLUETOOTH_CONNECT` runtime checks.
- **Nordic Semiconductor Android-BLE-Library** (`https://github.com/NordicSemiconductor/Android-BLE-Library`): Studied GATT queue & connection lifecycle patterns (not added as a dependency because `SurakshakNativePlugin.kt` already implements native GATT server/client).
- **RxAndroidBle** (`https://github.com/dariuszseweryn/RxAndroidBle`): Studied scan throttling & error handling; avoided adding RxJava overhead.
- **Firebase Cloud Messaging (`firebase-admin` / FCM)** (`https://github.com/firebase/firebase-android-sdk`): Used existing `firebase-admin/messaging` for optional background push dispatch.
- **OWASP MASVS / MASTG** (`https://github.com/OWASP/owasp-masvs`): Applied data minimization (no IMEI/IMSI/phone numbers in BLE ads, privacy-safe lock-screen notifications, consent gating).
- **Capacitor 9** (`https://github.com/ionic-team/capacitor`): Used existing Capacitor plugin event listeners.
