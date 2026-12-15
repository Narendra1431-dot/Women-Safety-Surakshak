# Bug 5: Smart Adaptive Battery Management — Resource Policy Matrix

| Resource | Normal (81–100%) | Adaptive (31–80%) | Battery Saver (16–30%) | Critical Saver (1–15%) | Emergency Priority (SOS Active) |
|---|---|---|---|---|---|
| **SOS (Call + SMS + GPS)** | Available | Available | Available | Available | **Priority** |
| **BLE Scan Mode** | `low_latency` | `low_latency` | `balanced` | `low_power` | `low_latency` |
| **BLE Scan Window / Delay** | 25s / 0.8s | 20s / 1.5s | 15s / 4s | 10s / 8s | 25s / 0.8s |
| **GPS Mode** | `normal` | `efficient` | `on_demand` | `on_demand` | `sos_priority` |
| **Non-Essential Sync** | Normal | Normal | Deferred | Deferred | Immediate |
| **UI Animations** | Normal | Normal | Reduced | Reduced | Safety UI preserved |
| **Fake Call** | Active | Active | Avoid disrupting active call | Avoid disrupting active call | SOS audio suppressor |
