# Bug 5: Smart Adaptive Battery Management — GPS Integration

- `BatteryResourcePolicy.gpsMode` exposes `'normal' | 'efficient' | 'on_demand' | 'sos_priority'`.
- Nearby Help (`MapScreen.tsx` & `location.service.ts`) already uses on-demand GPS + area-scoped caching and is preserved unchanged.
- SOS emergency location acquisition always runs with `sos_priority` regardless of battery level.
