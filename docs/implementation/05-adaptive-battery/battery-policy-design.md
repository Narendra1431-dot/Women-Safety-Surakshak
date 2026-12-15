# Bug 5: Smart Adaptive Battery Management — Battery Policy Design

## Centralized Thresholds (`BATTERY_THRESHOLDS`)
- **81%–100%**: `normal`
- **31%–80%**: `adaptive`
- **16%–30%**: `battery_saver`
- **1%–15%**: `critical_battery_saver`
- **SOS Active**: `emergency_priority` (overrides all battery-saving profiles regardless of battery %)
- **Hysteresis (`HYSTERESIS_RECOVERY_DELTA = 3%`)**: Prevents rapid flapping when discharging right on 80%, 30%, or 15%. Charging (`isCharging = true`) bypasses hysteresis upward for immediate recovery.
- **Invalid/Unknown Battery (`null`/`NaN`/`<0`/`>100`)**: Defaults safely to `normal` (or `battery_saver` if OS `isPowerSaveMode` is true).
