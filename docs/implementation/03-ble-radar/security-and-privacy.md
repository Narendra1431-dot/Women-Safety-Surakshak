# Bug 03: Advanced BLE Radar System — Security & Privacy Impact Assessment

1. **Normal Bluetooth Anonymization**: Non-Surakshak BLE devices are hashed with SHA-256 (`BT-<6-hex>`) in Kotlin; raw MAC addresses, device names, and contacts are never exposed to React UI or stored for GATT connections.
2. **Rotating Pseudonymous IDs**: Surakshak peers advertise only rotating `WS-XXXXXXXX` IDs (`ServiceData` <= 11 bytes), never phone numbers, user names, or GPS coordinates.
3. **Consent-Based Messaging**: `canSendConsentedMessage()` blocks private messaging until explicit user approval (`consentApproved && connectionStatus === 'connected'`) and blocks `normal_bluetooth` devices completely.
4. **Replay & Integrity**: `BleReplayGuard` (5-minute window + deduplication) and `signBleEmergencyPayload` / `verifyBleEmergencyPayload` prevent spoofed/replayed alerts.
