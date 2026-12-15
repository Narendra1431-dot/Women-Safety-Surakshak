# Bug 5: Smart Adaptive Battery Management — SOS Priority Protection

1. `App.tsx` synchronizes `isSosActive` directly into `useBatteryStore.getState().setSosActive(isSosActive)`.
2. In `evaluateBatteryProfile()`, `if (snapshot.sosActive) return 'emergency_priority';` executes **first**, overriding `battery_saver`, `critical_battery_saver`, and OS `isPowerSaveMode` even at 1% battery.
3. When SOS ends (`setSosActive(false)`), `evaluateBatteryProfile()` immediately recalculates the profile from current `levelPercent` and `isCharging` so the app never stays stuck in `emergency_priority`.
4. Existing SOS Call (`ACTION_CALL`), SMS (`SmsManager`), GPS, and `sosAudioSuppressor` logic remain 100% untouched.
