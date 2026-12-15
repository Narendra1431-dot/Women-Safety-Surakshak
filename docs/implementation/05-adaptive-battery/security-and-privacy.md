# Bug 5: Smart Adaptive Battery Management — Security & Privacy

- Battery percentage and charging state remain strictly local in Kotlin + Zustand (`useBatteryStore`).
- Battery telemetry is never uploaded to external servers or broadcast in BLE packets.
- `sanitizeBatteryPercent` validates `0..100` integer bounds and rejects `NaN`/negative/out-of-range values.
