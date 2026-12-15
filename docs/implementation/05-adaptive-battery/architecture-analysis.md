# Bug 5: Smart Adaptive Battery Management — Architecture Analysis

```
Android OS (ACTION_BATTERY_CHANGED / ACTION_POWER_SAVE_MODE_CHANGED)
   │  (event-driven BroadcastReceiver, deduplicated, unregistered in handleOnDestroy)
   ▼
SurakshakNativePlugin.kt (getBatteryStatus / onBatteryStateChanged)
   │
   ▼  Capacitor Bridge
useBatteryStore [src/stores/battery.store.ts]
   ├── evaluateBatteryProfile(snapshot, prevProfile) [src/services/battery/battery-policy.ts]
   ├── App.tsx: subscribes isSosActive -> setSosActive()
   ├── radar.store.ts: reads policy.bleScanMode, bleScanWindowMs, bleScanRestartDelayMs
   └── SafetySettingsScreen.tsx: renders localized Adaptive Battery status card
```
