# Bug 03: Advanced BLE Radar System — Reference Repositories

| Reference | URL | License | Maintenance | Adopted / Adapted / Rejected & Why |
|---|---|---|---|---|
| **Nordic Android-BLE-Library** | `https://github.com/nordicsemi/Android-BLE-Library` | BSD-3-Clause | Active | **Adapted patterns (no new dependency)**: Connection retry on GATT 133, MTU negotiation, CCCD notification subscription. Kept native Kotlin `BluetoothGatt` to avoid adding AAR bloat. |
| **AltBeacon Android Beacon Library** | `https://github.com/AltBeacon/android-beacon-library` | Apache-2.0 | Active | **Adapted distance/RSSI disclaimer**: RSSI-based proximity estimation (`estimateApproximateMeters`) with explicit disclaimer that RSSI is affected by walls/orientation and cannot give exact compass direction. Rejected beacon-only ranging. |
| **Android BluetoothLeGatt Sample** | `https://github.com/android/connectivity-samples/tree/main/BluetoothLeGatt` | Apache-2.0 | Official Sample | **Adopted lifecycle patterns**: `BluetoothLeScanner` callback cleanup, `BluetoothAdapter.ACTION_STATE_CHANGED`, `gatt.close()` on disconnect. |
| **Android Official Bluetooth Docs** | `https://developer.android.com/reference/android/bluetooth/le/BluetoothLeScanner` & `https://developer.android.com/develop/connectivity/bluetooth/bt-permissions` | Apache-2.0 | Official Docs | **Adopted**: Android 12+ (`BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`, `BLUETOOTH_ADVERTISE`), legacy `ACCESS_FINE_LOCATION` (<= API 30), and `isLeCodedPhySupported()` capability probing. |
