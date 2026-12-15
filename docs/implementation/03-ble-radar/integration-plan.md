# Bug 03: Advanced BLE Radar System — Integration Plan

1. Add `RadarDeviceCategory` (`'surakshak_user' | 'normal_bluetooth'`) in `src/types/radar.types.ts` and `createNormalBluetoothDevice` / `canSendConsentedMessage` in `src/services/radar/mesh.service.ts`.
2. Update `SurakshakNativePlugin.kt` (`getBluetoothStatus` PHY flags, dual-category `startBleRadarScan` with SHA-256 anonymization for Normal BT and 1500ms emission throttle) and `surakshak-native.ts`.
3. Update `radar.store.ts` with `leCodedPhySupported`, 20-entry Normal BT cap, duplicate request guard, and `sendConsentedPeerMessage`.
4. Update `RadarDisplay.tsx`, `NearbyParticipants.tsx`, and `en/te/hi/mr.json` for grey vs green/blue icons, honest RSSI proximity disclaimer, and localized badges.
5. Add automated tests in `tests/batch5/ble-radar-protocol.test.ts` and run full verification + Gradle builds.
