# Bug 5: Smart Adaptive Battery Management — Android Power Compliance

- Uses official `Intent.ACTION_BATTERY_CHANGED`, `PowerManager.ACTION_POWER_SAVE_MODE_CHANGED`, and `PowerManager.isPowerSaveMode`.
- Zero continuous battery polling loops.
- Zero permanent `WAKE_LOCK`s or exact alarms.
- Zero attempts to bypass Android Doze, App Standby, or hidden APIs.
- Preserves existing `SafeCheckinForegroundService` (`foregroundServiceType="location"`) without adding unnecessary foreground services.
