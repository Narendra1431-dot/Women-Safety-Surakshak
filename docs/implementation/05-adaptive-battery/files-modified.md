# Bug 5: Smart Adaptive Battery Management — Files Modified & Added

| File | Role |
|---|---|
| `src/services/battery/battery-policy.ts` (Added) | Centralized thresholds (`81%`, `31%`, `16%`, `15%`), 3% hysteresis, SOS override, and `getResourcePolicy()`. |
| `src/stores/battery.store.ts` (Added) | Centralized `useBatteryStore` with native/web monitoring, deduplication, and lifecycle cleanup. |
| `android/app/src/main/java/com/surakshak/womensafety/SurakshakNativePlugin.kt` (Modified) | Event-driven `ACTION_BATTERY_CHANGED` / `ACTION_POWER_SAVE_MODE_CHANGED` receiver, `getBatteryStatus()`, adaptive `scanMode`/`scanWindowMs` in `startBleRadarScan()`. |
| `src/services/android/surakshak-native.ts` (Modified) | Added `getBatteryStatus()`, `onBatteryStateChanged`, and `scanMode`/`scanWindowMs` options on `startBleRadarScan()`. |
| `src/stores/radar.store.ts` (Modified) | Wired `useBatteryStore.getState().policy` into `startBleRadarScan` & `onBleScanTimeout`. |
| `src/App.tsx` (Modified) | Initialized `useBatteryStore` monitor on mount and synced `isSosActive` -> `setSosActive()`. |
| `src/components/screens/SafetySettingsScreen.tsx` (Modified) | Added non-intrusive localized `adaptive-battery-card`. |
| `src/i18n/locales/{en,te,hi,mr}.json` (Modified) | Added 8 `ui.battery*` keys across all 4 languages. |
| `tests/batch5/bug5-adaptive-battery.test.ts` (Added) | Unit & integration tests for thresholds, hysteresis, charging recovery, SOS priority, and deduplication. |
