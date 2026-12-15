# Bug 5: Smart Adaptive Battery Management — Battery Performance

- **Event-driven BroadcastReceiver**: Zero polling timers; emits `onBatteryStateChanged` only when `levelPercent`, `isCharging`, or `isPowerSaveMode` changes.
- **Zustand Deduplication**: `applyBatteryUpdate` skips state updates when the evaluated state & profile are unchanged.
- **Adaptive BLE Duty Cycle**: `battery_saver` switches BLE scan to `SCAN_MODE_BALANCED` (15s window, 4s restart delay); `critical_battery_saver` switches to `SCAN_MODE_LOW_POWER` (10s window, 8s restart delay).
- **Physical mAh/discharge measurements**: Pending physical Android device attachment.
