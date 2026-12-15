# Bug 03: Advanced BLE Radar System — Root Cause Analysis

| # | Issue | Root Cause | File / Symbol | Fix |
|---|---|---|---|---|
| 1 | Normal Bluetooth devices not shown on Radar | `startBleRadarScan` used a single `ScanFilter` for `SURAKSHAK_SERVICE_UUID`, discarding all other BLE advertisements. | `SurakshakNativePlugin.kt` (`startBleRadarScan`) | Scan without dropping non-Surakshak packets, classify by `SURAKSHAK_SERVICE_UUID` / `serviceData`, and anonymize non-Surakshak devices as `BT-<SHA256-6HEX>`. |
| 2 | No UI distinction between Normal BT and Surakshak Users | `RadarParticipant` lacked `deviceCategory`; `RadarDisplay` & `NearbyParticipants` only styled Surakshak peers. | `src/types/radar.types.ts`, `RadarDisplay.tsx`, `NearbyParticipants.tsx` | Added `deviceCategory?: 'surakshak_user' \| 'normal_bluetooth'`, grey `Bluetooth` blips vs green/blue `Shield` blips, and disabled messaging/connect controls for `normal_bluetooth`. |
| 3 | Unconsented / Normal BT messaging risk | No helper verified `consentApproved && connectionStatus === 'connected'` before peer chat. | `src/services/radar/mesh.service.ts`, `src/stores/radar.store.ts` | Added `canSendConsentedMessage()` and `sendConsentedPeerMessage()`, plus blocked `sendDirectPeerAlert` on `normal_bluetooth`. |
| 4 | High bridge traffic on repeated advertisements | `onScanResult` called `notifyListeners` on every duplicate frame. | `SurakshakNativePlugin.kt` (`handleScanResult`) | Added 1500ms per-address emission throttle and capped `normal_bluetooth` entries at 20. |
