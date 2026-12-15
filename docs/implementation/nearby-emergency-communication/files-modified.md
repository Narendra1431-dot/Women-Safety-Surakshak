# Files Modified

- `android/app/src/main/java/com/surakshak/womensafety/SurakshakNativePlugin.kt` (BLE primary `0x5352` `"SR1|"` manufacturer data, `MATCH_MODE_AGGRESSIVE`, `showEmergencyNotification`)
- `src/services/android/surakshak-native.ts` (`bleToken` payload field, `showEmergencyNotification`)
- `src/services/radar/radar-backend.ts` (created Express `/api/radar` router + SSE + FCM + TTL/rate-limit/block/SOS state)
- `server.ts` (mounted `/api/radar` router)
- `src/services/radar/radar-sync.service.ts` (created client API, offline queue, localized SOS message formatter)
- `src/stores/radar.store.ts` (verified users, connections, chat, SSE stream, SOS broadcast/ack/live location/stop)
- `src/components/radar/EmergencyAlertPopup.tsx` (created deduplicated recipient SOS popup)
- `src/components/screens/RadarScreen.tsx` (separated Section A Nearby Surakshak Users & Section B Other Bluetooth Devices + chat drawer)
- `src/App.tsx` (SSE stream lifecycle, Channel A SOS broadcast, global `EmergencyAlertPopup`)
- `src/i18n/locales/{en,te,hi,mr}.json` (added 23 `radarComm.*` keys across all 4 languages)
- `tests/batch5/nearby-emergency-comm.test.tsx` (added 3 integration/UI test suites)
