# Bug 5: Smart Adaptive Battery Management — Problem Analysis

## Objective
Implement an automatic, centralized, battery-aware resource management system across Android Kotlin and React/TypeScript with 80%, 30%, and 15% thresholds, charging recovery, and unconditional **SOS Emergency Priority** protection.

## Audit Inventory
| Feature | Resource Usage | Safety Importance | Existing Execution Mode | Optimization Allowed |
|---|---|---|---|---|
| SOS (Call + SMS + GPS) | High (burst) | Critical | Event-driven | Never disabled; Emergency Priority overrides battery saving |
| Safe Check-In Foreground Service | Medium (`foregroundServiceType="location"`) | High | User-started foreground service | Preserved |
| BLE Radar | Medium-High (`BluetoothLeScanner`) | High (when open) | 25s scan window while active | Scan mode & restart interval scale by profile (`low_latency` -> `balanced` -> `low_power`) |
| Nearby Help | Medium (HTTP + 1 GPS fix) | High | On-demand when opened | Cache & circuit breaker; GPS on-demand at low battery |
| Fake Call | Medium (TTS + Ringtone) | High (active call) | Overlay-scoped | Never interrupted while active (except SOS audio suppressor) |
| Non-essential Sync | Low-Medium | Low | Periodic | Deferred in `battery_saver` & `critical_battery_saver` |
