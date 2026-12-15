# Surakshak — Two-Device Physical Testing Checklist

Status: **ALL PENDING — none of these tests have been performed on real hardware.**
Devices: two Android 8.0+ phones (recommended: one Xiaomi/Redmi + one Samsung/Pixel), separate Surakshak accounts, SIMs with SMS/call credit, signed `Surakshak-v1.0-universal-release.apk` (com.surakshak.womensafety, v1.0.3 / versionCode 4).

| # | Area | Test | Expected result | Status |
|---|---|---|---|---|
| 1 | SOS | Trigger SOS on Device A (button) | Primary contact SMS sent with GPS + map link + IncidentID; telemetry shows `sent` | **PENDING** |
| 2 | SOS | Primary contact unreachable (bad number) | Secondary contact SMS sent; call fallback attempted | **PENDING** |
| 3 | Calls | CALL_PHONE path on Device A | Dialer/call placed to primary contact after SMS | **PENDING** |
| 4 | SMS | Verify SMS actually arrives on contact phone (not just provider-accepted) | Message body contains GPS, accuracy, incident code | **PENDING** |
| 5 | GPS | SOS with location services OFF | Fallback location text / degraded accuracy reflected in SMS and telemetry `gpsStatus` | **PENDING** |
| 6 | Nearby Help | Open Nearby Help on cellular (<5 s) | First useful police/hospital/pharmacy within 5 s; cache hits <50 ms on reopen | **PENDING** |
| 7 | BLE | Radar open on both devices | Both appear under **Nearby Surakshak Users**; unrelated BLE devices only under Other | **PENDING** |
| 8 | BLE | Connect + chat both directions | Messages show Sent/Delivered; block/report works | **PENDING** |
| 9 | BLE | SOS on Device A while Radar open on B | EmergencyAlertPopup + privacy-safe lock-screen notification on B; `I Can Help` ack; location share stops on SOS cancel | **PENDING** |
| 10 | Background | App backgrounded/screen off, then SOS | SOS still triggers; foreground service notification visible | **PENDING** |
| 11 | Battery | Battery saver ON + Xiaomi "no restrictions" not granted | App surfaces battery-restriction guidance; SOS still works (emergency override) | **PENDING** |
| 12 | Offline | Airplane mode: SOS then reconnect | SMS (cellular) still works or drafts; queued events sync after reconnect; no duplicates | **PENDING** |
| 13 | Community | Incident report with consent on A | Appears instantly at top of B's community feed, ~1 km approximate area only, no private media | **PENDING** |
| 14 | Community | helpful / outdated / report actions from B | Counters update live; 3 reports hide the post | **PENDING** |
| 15 | Privacy | Anonymous incident publish | No real user id or name in the feed payload | **PENDING** |
| 16 | Upgrade | Install over previous version | Contacts, settings, local data preserved | **PENDING** |

Sign-off rule: a test may only be marked PASS after it is executed on the physical devices and the observed behavior matches. Unit tests passing does NOT count.

## Scenario preparation notes (how to run each test)

1. **SOS + SMS**: sign in on Device A, add a reachable primary contact (Device B's SIM number), press SOS. Check B's Messages app (not just A's telemetry).
2. **Secondary fallback**: set an intentionally invalid primary number, trigger SOS, verify the secondary SMS sends and the call fallback dialog appears.
3. **CALL_PHONE**: with Phone permission granted, verify the dialer/call to the primary contact starts after SMS.
4. **SMS arrival**: confirm message body includes GPS coordinates, accuracy, map link, incident code.
5. **GPS off**: disable location services, trigger SOS, verify fallback text in SMS and `gpsStatus` in telemetry.
6. **Nearby Help**: cellular data only, cold open Nearby Help (expect ≤5 s), reopen for cache (<50 ms).
7. **BLE discovery**: open Radar on both devices; both should appear under Nearby Surakshak Users; other BLE devices under Other.
8. **BLE connect + chat**: request connection, accept on the other device, exchange messages, verify Sent/Delivered; test block/report.
9. **SOS popup**: trigger SOS on A while Radar is open on B; verify EmergencyAlertPopup, lock-screen notification, "I Can Help" ack, and that location sharing stops after SOS cancel.
10. **Background**: background the app / screen off, trigger SOS via any available entry, verify foreground-service notification.
11. **Battery**: enable battery saver; on Xiaomi set no "no restrictions"; verify in-app battery guidance appears and SOS still works.
12. **Offline/reconnect**: airplane mode → SOS → verify SMS/drafts; reconnect and confirm queued events sync without duplicates.
13. **Community publication**: incident report with consent on A; verify instant appearance on B, ~1 km approximate area, no private media.
14. **Community actions**: helpful/outdated/report from B; counters update; 3 reports hide the post.
15. **Privacy**: anonymous publish; inspect the network payload to confirm no real user id or name.
16. **Upgrade**: install the new APK/AAB over the previous version without uninstalling; verify contacts/settings/local data preserved.

**Status rule unchanged: every test remains PENDING until executed on physical devices. Unit tests and emulator runs do NOT count as PASS.**
