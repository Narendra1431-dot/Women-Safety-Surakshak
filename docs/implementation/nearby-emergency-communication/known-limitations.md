# Known Limitations

1. **Physical 2-Phone BLE & FCM Verification Pending**: Requires two physical Android phones with Bluetooth enabled and Firebase credentials configured to verify over-the-air BLE discovery and background FCM delivery.
2. **In-Memory Backend State**: `createRadarBackendState()` stores active presence, connections, messages, and SOS events in Express memory (with TTL cleanup); for multi-instance production scaling, back this interface with Firestore or PostgreSQL.
3. **Device Without BLE Peripheral Advertising**: Older/budget phones where `BluetoothLeAdvertiser` is null rely on opt-in backend proximity discovery (`discoveryMethod: 'backend'`).
