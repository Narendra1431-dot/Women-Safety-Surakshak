# Bug 5: Smart Adaptive Battery Management — Reference Repositories & Docs

| Reference | URL | License | Decision |
|---|---|---|---|
| **AndroidX WorkManager & Lifecycle** | `https://github.com/androidx/androidx` | Apache-2.0 | **Adopted concepts**: Lifecycle-aware observer cleanup; deferred work policy. Never used WorkManager for immediate SOS. |
| **Android Foreground Service Samples** | `https://github.com/android/foreground-service-samples` | Apache-2.0 | **Researched**: Preserved existing `SafeCheckinForegroundService` (`foregroundServiceType="location"`) without adding unnecessary foreground services. |
| **Landomen ForegroundServiceSamples** | `https://github.com/landomen/ForegroundServiceSamples` | Repo-specific | **Researched**: Confirmed Android 14+ foreground service type compliance; avoided keeping app alive with extra FGS. |
| **Android Performance Samples** | `https://github.com/android/performance-samples` | Apache-2.0 | **Adopted concepts**: Avoid continuous polling and unnecessary wake locks; deduplicate bridge events. |
| **Android BatteryManager & Power Docs** | `https://developer.android.com/reference/android/os/BatteryManager`, `https://developer.android.com/training/monitoring-device-state/doze-standby`, `https://developer.android.com/topic/performance/power/power-details`, `https://developer.android.com/topic/performance/background-optimization`, `https://source.android.com/docs/core/power/mgmt` | Apache-2.0 | **Adopted**: Event-driven `ACTION_BATTERY_CHANGED` + `ACTION_POWER_SAVE_MODE_CHANGED` broadcast receiver; full Doze/App Standby compliance. |
