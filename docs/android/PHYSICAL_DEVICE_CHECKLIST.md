# SURAKSHAK — Batch 1 Physical-Device Testing Checklist

## Automated Verification (Completed in CI / Host)
- `tsc --noEmit`: TypeScript static type checking across `src/`, `tests/`, and `server.ts`.
- `vitest run`: Unit and jsdom integration tests for Calculator navigation stack, SOS triple-trigger state machine, GPS stale/live formatting, motion classification, and bilingual Fake Call conversation logic.
- `vite build` + `cap sync android` + `.\gradlew.bat :app:assembleDebug`: Full Kotlin/Java compilation and APK packaging.

> **Important**: Automated tests run in Node/jsdom and **cannot** prove real Android hardware sensors, GPS satellite lock, cellular dialer behavior, or OS TTS/SpeechRecognizer audio output. Execute every physical-device check below on a real Android phone before approving Batch 1.

---

## Real-Device Verification Checklist (`app-debug.apk`)

### 1. Calculator Navigation
- [ ] Open Calculator from Home -> compute `7 × 8 = 56` -> press **Android hardware Back** -> verify return to Home (app does NOT exit).
- [ ] Reopen Calculator -> verify `56` is preserved -> press **Toolbar Back** -> verify return to Home.
- [ ] Navigate `Home -> Profile -> Settings -> Open Calculator Disguise` -> use **Android edge swipe-back gesture** -> verify return to Settings -> swipe back -> Profile -> swipe back -> Home.
- [ ] Repeat open/close 10 times rapidly -> verify no crash, freeze, or duplicate screen.

### 2. Real-Time GPS Location Sharing
- [ ] Open **Live Tracking & Journeys -> Continuous Live Location** with GPS OFF -> verify honest `disabled` status.
- [ ] Grant **Precise** location permission -> verify `Live GPS` badge, `Latitude`, `Longitude`, `Accuracy` (meters), `Updated` timestamp, and `https://www.google.com/maps/search/?api=1&query=...` URL match your real physical location.
- [ ] Check consent checkbox -> tap **Start Live Location Share** -> walk 50+ meters outdoors -> verify coordinates and `Updated` timestamp update in real time.
- [ ] Tap **Share** -> verify Android native Share sheet opens with formatted coordinates + Google Maps URL.
- [ ] Tap **Stop Sharing Location** -> verify tracking stops.

### 3. SOS Triple Trigger Emergency Call
- [ ] Tap SOS button once, twice, then a third time within 1.5s -> verify countdown starts with `SRK-SOS-...` incident ID.
- [ ] Test **Cancel** during countdown -> verify no dialer opens and SOS resets cleanly.
- [ ] Let countdown reach `0` -> verify Android Dialer (`ACTION_DIAL`) opens with configured number `90596612006` (or your selected Primary contact).
- [ ] Return to Surakshak from Dialer -> verify **no duplicate dialer launch** occurs for the same incident and status shows `dialer opened` (not "call connected").

### 4. Real-Time Walking Detection
- [ ] Open **Safe Check-In** -> tap **Start Sensor** (or start Safe Check-In).
- [ ] Stand still for 15 seconds -> verify status shows `STATIONARY`.
- [ ] Walk normally with phone in hand, then in pocket -> verify status switches to `WALKING` with cadence ~1.2–2.2 Hz.
- [ ] Jog/run briefly -> verify status switches to `RUNNING` with cadence ≥2.5 Hz.
- [ ] Ride in a car/auto (>16 km/h) -> verify status shows `VEHICLE / NON-WALKING` rather than false `WALKING`.

### 5. Interactive Fake Call (English & Telugu)
- [ ] Tap **Fake Call -> Ring Immediately** -> verify **"Simulated Safety Call • Not a Real Call"** badge and incoming ringtone.
- [ ] Tap **Answer** -> verify ringtone stops and first spoken greeting plays via Android TTS.
- [ ] Grant microphone permission -> tap **Speak Response** -> say `"I am in an auto near the gate"` -> verify speech is recognized and caller speaks a contextual reply.
- [ ] Switch language to **తెలుగు** -> tap **Speak Response** or **Quick Reply** -> verify Telugu TTS speaks clearly.
- [ ] Test **Mute**, **Repeat**, and **End Call** -> verify all TTS/microphone resources stop immediately when the call ends.
