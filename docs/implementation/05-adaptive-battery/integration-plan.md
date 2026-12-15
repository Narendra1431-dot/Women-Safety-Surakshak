# Bug 5: Smart Adaptive Battery Management — Integration Plan

1. Create `battery-policy.ts` and `battery.store.ts`.
2. Add native `batteryStateReceiver`, `getBatteryStatus`, and adaptive `startBleRadarScan` in `SurakshakNativePlugin.kt` & `surakshak-native.ts`.
3. Connect `radar.store.ts` to `useBatteryStore` policy.
4. Connect `App.tsx` lifecycle & `isSosActive` override to `useBatteryStore`.
5. Add localized `adaptive-battery-card` to `SafetySettingsScreen.tsx` + `en/te/hi/mr.json`.
6. Add `tests/batch5/bug5-adaptive-battery.test.ts` and run full verification + builds.
