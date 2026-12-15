# Bug 03: Advanced BLE Radar System — BLE Protocol Design

- **Service UUID**: `6b8e5f10-4d3a-4e12-9f50-574f4d454e53`
- **Mesh/Alert Characteristic UUID**: `6b8e5f11-4d3a-4e12-9f50-574f4d454e53` (`PROPERTY_WRITE | PROPERTY_READ | PROPERTY_NOTIFY`, `CCCD 0x2902`)
- **Advertising Payload**:
  - Primary `AdvertiseData`: 128-bit Service UUID only (no device name, no GPS, no phone number).
  - `ScanResponse`: Rotating pseudonymous `participantId` (`WS-XXXXXXXX`, <= 11 bytes UTF-8).
- **Normal Bluetooth Classification**: Any BLE device without `SURAKSHAK_SERVICE_UUID` is classified as `normal_bluetooth`, anonymized via `BT-<SHA256(mac).take(6)>`, and never stored for GATT connections.
- **Integrity & Replay Protection**: FNV-1a dual-32-bit integrity tag + nonce + 5-minute replay window (`BleReplayGuard`), plus receiver `ACK|<alertId>` notification over CCCD.
