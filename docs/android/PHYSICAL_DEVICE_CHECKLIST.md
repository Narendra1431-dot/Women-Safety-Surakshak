# SURAKSHAK — Batch 1 Physical-Device Testing Checklist

## Verification Separation Policy

- **Automated Verification (Host / CI)**: Verified via `tsc --noEmit`, `vitest run`, `vite build`, `cap sync android`, and `.\gradlew.bat :app:assembleDebug`.
- **Real-Device Verification (Physical Android Phone)**: **NOT TESTED** in this environment (`adb devices` returned 0 connected devices). No physical GPS, accelerometer, cellular dialer, TTS/SpeechRecognizer, or hardware Back test is claimed as passed.

---

## Physical-Device Test Cases (`app-debug.apk`)

### Feature 1 — Calculator Disguise Navigation

| Test ID | Feature | Preconditions | Exact Test Steps | Expected Result | Actual Result | Status | Evidence Required |
|---|---|---|---|---|---|---|---|
| `PHY-CALC-01` | Calculator Hardware Back | App installed; on Home screen | 1. Tap **Calculator**. 2. Enter `7 × 8 =`. 3. Press Android hardware **Back**. | Calculator closes and returns to Home; app does NOT exit. | Not executed (no device) | `NOT TESTED` | Screen recording / ADB log |
| `PHY-CALC-02` | Calculator State Preservation & Toolbar Back | After `PHY-CALC-01` | 1. Tap **Calculator**. 2. Verify `56` is displayed. 3. Tap Toolbar **Back**. | State `56` is preserved; returns to Home. | Not executed (no device) | `NOT TESTED` | Screenshot |
| `PHY-CALC-03` | Multi-Screen Stack & Swipe-Back | On Home screen | 1. Open **Profile → Settings → Launch Now**. 2. Perform Android edge **swipe-back** 3 times. | Returns Settings → Profile → Home without crashing or exiting early. | Not executed (no device) | `NOT TESTED` | Screen recording |

---

### Feature 2 — Real-Time GPS Location Sharing

| Test ID | Feature | Preconditions | Exact Test Steps | Expected Result | Actual Result | Status | Evidence Required |
|---|---|---|---|---|---|---|---|
| `PHY-GPS-01` | GPS Disabled & Permission Denied | Device Location OFF | 1. Open **Live Tracking & Journeys → Continuous Live Location**. 2. Observe status. 3. Deny permission when prompted. | Shows honest `disabled` / `permission denied` status; never fabricates coordinates. | Not executed (no device) | `NOT TESTED` | Screenshot |
| `PHY-GPS-02` | Live Coordinates & Movement Update | Precise Location ON outdoors | 1. Grant Precise Location. 2. Verify `Latitude`, `Longitude`, `Accuracy` (m), `Updated`, and Google Maps URL. 3. Check consent & tap **Start Live Location Share**. 4. Walk 50m+. | Coordinates and `Updated` timestamp update in real time; badge shows `Live GPS`. | Not executed (no device) | `NOT TESTED` | Before/after screenshots + Maps pin |
| `PHY-GPS-03` | Android Share & Immediate Stop | Live sharing active | 1. Tap **Share** and inspect Android share sheet. 2. Tap **Stop Sharing Location**. | Share sheet opens with Google Maps URL; GPS watch stops immediately on Stop. | Not executed (no device) | `NOT TESTED` | Screenshot + battery/location icon check |

---

### Feature 3 — SOS Triple Trigger Emergency Call

| Test ID | Feature | Preconditions | Exact Test Steps | Expected Result | Actual Result | Status | Evidence Required |
|---|---|---|---|---|---|---|---|
| `PHY-SOS-01` | Triple-Trigger & Cancel | On Home screen | 1. Tap SOS 3 times within 1.5s. 2. Tap **Cancel** during countdown. | Countdown shows `SRK-SOS-...`; Cancel aborts without opening Dialer. | Not executed (no device) | `NOT TESTED` | Screen recording |
| `PHY-SOS-02` | Configured 11-Digit Number Confirmation (`90596612006`) | No primary contact or `90596612006` active | 1. Trigger SOS 3× and let countdown finish. 2. Inspect SOS Outcome banner. | Displays 11-digit warning and `confirmation required` without auto-placing a call. | Not executed (no device) | `NOT TESTED` | Screenshot |
| `PHY-SOS-03` | Single Dialer Handoff (`ACTION_DIAL`) | Explicit user confirmation to test dialer | 1. Tap **Call** on SOS Outcome banner. 2. Verify Android Dialer opens (`ACTION_DIAL`). 3. Press Back to return to Surakshak. | Dialer opens once with target number; app does not claim call connected or re-launch Dialer. | Not executed (no device) | `NOT TESTED` | Screenshot (do not place real emergency call) |

---

### Feature 4 — Real-Time Walking Detection

| Test ID | Feature | Preconditions | Exact Test Steps | Expected Result | Actual Result | Status | Evidence Required |
|---|---|---|---|---|---|---|---|
| `PHY-WALK-01` | Stationary vs Walking vs Running | Open **Safe Check-In** → **Start Sensor** | 1. Stand still 15s. 2. Walk 30s (hand & pocket). 3. Run 15s. | Transitions `STATIONARY` → `WALKING` (1.2–2.2 Hz) → `RUNNING` (≥2.5 Hz). | Not executed (no device) | `NOT TESTED` | Screen recording |
| `PHY-WALK-02` | Vehicle Movement Filter | Riding in car/auto (>16 km/h) | 1. Start Sensor in moving vehicle. 2. Observe status for 30s. | Shows `VEHICLE / NON-WALKING`; does NOT reset Safe Check-In stationary timer. | Not executed (no device) | `NOT TESTED` | Screenshot |

---

### Feature 5 — Interactive Fake Call (English & Telugu)

| Test ID | Feature | Preconditions | Exact Test Steps | Expected Result | Actual Result | Status | Evidence Required |
|---|---|---|---|---|---|---|---|
| `PHY-CALL-01` | English & Telugu TTS + Mic Interaction | Mic permission available | 1. Tap **Fake Call → Ring Immediately**. 2. Verify **"Simulated Safety Call"** label. 3. Tap **Answer**. 4. Speak in English, then toggle **EN → తెలుగు** and test **Quick Reply** / **Speak Response**. | Ringtone stops on Answer; initial TTS greeting plays; speech recognition & Telugu/English replies work. | Not executed (no device) | `NOT TESTED` | Screen + audio recording |
| `PHY-CALL-02` | Controls & Resource Cleanup | In active Fake Call | 1. Toggle **Mute**, **Speaker**, **Repeat**. 2. Tap **End Call**. | Mute silences TTS; Speaker routes audio; End Call stops TTS/mic immediately. | Not executed (no device) | `NOT TESTED` | Logcat / mic indicator check |
