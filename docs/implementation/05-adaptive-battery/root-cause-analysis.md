# Bug 5: Smart Adaptive Battery Management — Root Cause Analysis

| # | Issue | Root Cause | File / Symbol | Fix |
|---|---|---|---|---|
| 1 | No native Android battery/power-save telemetry | `SurakshakNativePlugin.kt` had no `ACTION_BATTERY_CHANGED` / `ACTION_POWER_SAVE_MODE_CHANGED` receiver or `getBatteryStatus`. | `SurakshakNativePlugin.kt` | Registered event-driven `batteryStateReceiver` in `load()` with deduplication + cleanup in `handleOnDestroy()`. |
| 2 | No centralized battery policy or state machine | No `battery-policy.ts` or `useBatteryStore` existed; thresholds were unconfigured. | `src/services/battery/battery-policy.ts`, `src/stores/battery.store.ts` | Implemented centralized `BATTERY_THRESHOLDS` (`81%`, `31%`, `16%`, `15%`), 3% discharge hysteresis, charging recovery, and `emergency_priority` SOS override. |
| 3 | BLE Radar always used `SCAN_MODE_LOW_LATENCY` | `startBleRadarScan` hardcoded `SCAN_MODE_LOW_LATENCY` and 800ms restart delay regardless of battery level. | `SurakshakNativePlugin.kt`, `src/stores/radar.store.ts` | Wired `policy.bleScanMode`, `bleScanWindowMs`, and `bleScanRestartDelayMs` from `useBatteryStore`. |
