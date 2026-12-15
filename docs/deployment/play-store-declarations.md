# SURAKSHAK — Google Play Console Declarations & Account Deletion

## 1. Restricted permissions in `android/app/src/main/AndroidManifest.xml`

| Permission | In manifest | In-app purpose | Play Console action required |
| --- | --- | --- | --- |
| `SEND_SMS` | yes (line 31) | Emergency SOS SMS to the user's chosen primary/secondary contacts on SOS trigger | **Permissions Declaration Form** (SMS category: "Emergency SMS to user-designated contacts, on user action, no marketing/verification use"). Review may require a demo video of the SOS flow. |
| `CALL_PHONE` | yes (line 32) | Places a call to the primary emergency contact after SMS fallback attempts | Same declaration form (Phone category: emergency call on user action, Dial permission alternative NOT sufficient because auto-dial is required). |
| `ACCESS_BACKGROUND_LOCATION` | yes (line 9) | Safe Check-In foreground-service location continuity and background SOS telemetry | Play Console **Location Permissions Declaration** with video demonstrating the foreground-service notification and in-app disclosure screen. |
| `BLUETOOTH_SCAN` / `CONNECT` / `ADVERTISE` (+ legacy `BLUETOOTH`/`BLUETOOTH_ADMIN` capped at SDK 30) | yes (lines 19–23) | Safety Radar peer discovery using rotating anonymous IDs; `neverForLocation` should be asserted via `android:usesPermissionFlags="neverForLocation"` on `BLUETOOTH_SCAN` if radar geolocation is not derived from BLE | Declare in the "Nearby devices" permission section; no restricted-access form needed (runtime permission only). |
| `RECORD_AUDIO` | yes (line 26) | Optional audio evidence during incident capture and interactive Fake Call (speech recognition) | Runtime permission only; declare in the Data Safety form if audio evidence can be uploaded. |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | yes (line 16) | Keeps SOS/Check-In alive under aggressive OEM battery managers | Not restricted; disclose the reason in Play listing/data-safety notes. |

Data Safety form must declare: location (approximate + precise, collected for safety features, not shared publicly), contacts (user-provided, never shared), audio (optional, user-initiated), and account/email (Firebase auth).

## 2. Account deletion

- **In-app**: implemented at `src/services/cloud/firebase.service.ts` → `deleteAccount()` (Firebase `deleteUser`), exposed from the account/settings UI ("Delete Account").
- **Web requirement**: Google Play requires a **web URL for account deletion** for apps with account creation. Options:
  1. Publish the existing in-app deletion flow's documentation page, or
  2. Add a simple authenticated deletion web page on the deployment domain.
- **Pending blocker**: the production web URL is not yet live (Cloudflare credentials unavailable), so the deletion URL cannot be registered in Play Console yet. Documented placeholder: `https://<production-domain>/privacy` states the deletion path; once the domain is live, register the deletion URL in Play Console → App content → Account deletion.

## 3. Signing

Release APK/AAB signing config and keystore passwords remain in the local signing setup and are **not** exposed in this repository, logs, or CI. Never commit the keystore or its passwords.
