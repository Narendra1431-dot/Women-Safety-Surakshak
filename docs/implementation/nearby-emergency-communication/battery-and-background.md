# Battery and Background

- Integrates with Bug 5 `useBatteryStore` adaptive BLE scan policy (`low_latency`, `balanced`, `low_power`) and scan window limits (`8s–30s`).
- SOS triggers `Emergency Priority` overriding battery-saving throttling.
- `SurakshakNativePlugin` unregisters receivers and stops BLE scan/advertising in `handleOnDestroy()` and when Radar stops.
