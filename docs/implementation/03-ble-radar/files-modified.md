# Bug 03: Advanced BLE Radar System — Files Modified

| File | Previous Behavior | New Behavior |
|---|---|---|
| `src/types/radar.types.ts` | No `deviceCategory` on `RadarParticipant`. | Added `RadarDeviceCategory = 'surakshak_user' \| 'normal_bluetooth'`. |
| `src/services/radar/mesh.service.ts` | Only `createVerifiedParticipant`. | Added `createNormalBluetoothDevice()` and `canSendConsentedMessage()`. |
| `android/app/src/main/java/com/surakshak/womensafety/SurakshakNativePlugin.kt` | Scanned only `SURAKSHAK_SERVICE_UUID`; no PHY flags; no RSSI throttle. | Reports `leCodedPhySupported`/`le2MPhySupported`; classifies `surakshak_user` vs anonymized `normal_bluetooth` (`BT-<SHA256>`); throttles duplicate emissions to 1500ms. |
| `src/services/android/surakshak-native.ts` | Missing `leCodedPhySupported`/`le2MPhySupported` and `deviceCategory`. | Added PHY capability flags and `deviceCategory` on `onBlePeerDiscovered`. |
| `src/stores/radar.store.ts` | No `normal_bluetooth` cap or `sendConsentedPeerMessage`. | Caps `normal_bluetooth` at 20, blocks duplicate connection requests and unconsented/normal-BT messaging. |
| `src/components/radar/RadarDisplay.tsx` | Single blip style (`•`). | Grey `Bluetooth` blip for `normal_bluetooth`, Blue/Green `Shield` blip for `surakshak_user`, plus RSSI proximity disclaimer. |
| `src/components/radar/NearbyParticipants.tsx` | All peers showed Connect/Send buttons. | Shows `Normal Bluetooth` vs `Surakshak User` badge and disables Connect/Messaging on `normal_bluetooth`. |
| `src/i18n/locales/{en,te,hi,mr}.json` | Missing dual-category Radar UI keys. | Added `ui.radarNormalBluetooth`, `ui.radarSurakshakUser`, `ui.radarNormalBtNoMessaging`, `ui.radarProximityDisclaimer`. |
| `tests/batch5/ble-radar-protocol.test.ts` | Protocol & Android BLE lifecycle tests. | Added dual-category classification, consent-based messaging, and grey/blue/green blip rendering tests. |
