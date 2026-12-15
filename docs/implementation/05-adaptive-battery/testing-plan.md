# Bug 5: Smart Adaptive Battery Management — Testing Plan

- Thresholds: `100`, `81`, `80`, `79`, `31`, `30`, `29`, `16`, `15`, `14`, `1`, `0`, `null`/`NaN`/`-5`/`150`.
- Hysteresis & charging recovery: discharging bounce vs charging recovery.
- SOS Priority: SOS at `10%` & `1%` -> `emergency_priority` (`low_latency`, `sos_priority`), ending SOS -> restores `critical_battery_saver`.
- Duplicate update suppression.
- Full regression suite for Bugs 1–4 + `check-i18n.mjs` + `tsc --noEmit` + `vite build` + `cap sync android` + Gradle `assembleRelease assembleDebug`.
