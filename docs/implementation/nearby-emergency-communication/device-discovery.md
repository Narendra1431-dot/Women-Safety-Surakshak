# Device Discovery

- `SurakshakNativePlugin.kt` parses `0x5352` `"SR1|"` manufacturer data and `WS1|` service data using `CALLBACK_TYPE_ALL_MATCHES` and `MATCH_MODE_AGGRESSIVE`.
- Discovered BLE tokens are resolved against authenticated Surakshak accounts via `POST /api/radar/resolve`.
- Devices without BLE peripheral advertising support (`blePeripheralSupported === false`) fall back to opt-in backend proximity discovery (`discoveryMethod: 'backend'`).
- Generic Bluetooth devices remain strictly separated in **Other Bluetooth Devices** (`normal_bluetooth`, anonymized `BT-XXXXXX`).
