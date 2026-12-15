# Bug 03: Advanced BLE Radar System — Battery & Performance Protection

1. **1500ms Native Scan Emission Throttle**: Duplicate BLE scan packets from the same MAC address are throttled in `SurakshakNativePlugin.kt` (`lastEmittedAt`) to at most 1 event per 1.5s, cutting Capacitor bridge traffic and React re-renders.
2. **Normal Bluetooth Cap**: `radar.store.ts` caps `normal_bluetooth` entries at 20 so crowded areas do not cause unbounded memory or DOM growth.
3. **25s Scan Window & Clean Teardown**: Scanning stops automatically on `stopRadar()`, Bluetooth OFF (`ACTION_STATE_CHANGED`), and `handleOnDestroy()`; no permanent background scan service is left running when Radar is closed.
