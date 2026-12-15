# Root Cause Analysis

1. **BLE Primary Advertisement lacked Rotating Token**: `startBleAdvertising` only placed `serviceData` in `SCAN_RSP` (`scanResponse`), not in the primary `ADV_IND` packet. Passive/cached scans on Android OEMs often emit `onScanResult` before `SCAN_RSP` arrives, causing `serviceData` to be null and falling back to an unverified `WS-$macSuffix`.
2. **Missing Scan Match Settings**: `startBleRadarScan` did not set `CALLBACK_TYPE_ALL_MATCHES`, `MATCH_MODE_AGGRESSIVE`, or `MATCH_NUM_MAX_ADVERTISEMENT`.
3. **No Backend Token-to-Account Mapping**: Rotating BLE tokens were never registered or resolved against authenticated Surakshak accounts via Express.
4. **No Real-Time Messaging, SOS Popup, or Live Location Endpoints**: Connections, 1-to-1 messaging, emergency popups, acknowledgments, and live location sharing existed only as local stubs.
