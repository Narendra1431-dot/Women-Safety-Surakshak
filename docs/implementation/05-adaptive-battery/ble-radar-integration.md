# Bug 5: Smart Adaptive Battery Management — BLE Radar Integration

- `radar.store.ts` reads `useBatteryStore.getState().policy` (`bleScanMode`, `bleScanWindowMs`, `bleScanRestartDelayMs`) when starting or restarting `SurakshakNative.startBleRadarScan(...)`.
- `SurakshakNativePlugin.kt` maps `scanMode` (`low_latency` / `balanced` / `low_power`) to `ScanSettings.SCAN_MODE_*` and clamps `scanWindowMs` (`8000..30000 ms`).
- Bug 3 dual-category classification (`normal_bluetooth` vs `surakshak_user`), consent-based messaging, GATT connections, and 1500ms duplicate throttling remain 100% intact.
