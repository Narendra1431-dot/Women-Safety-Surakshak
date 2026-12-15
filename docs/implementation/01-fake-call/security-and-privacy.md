# Bug 01: Fake Call — Security, Privacy & Battery Audit

## Security & Privacy Controls
1. **Zero API Secrets in APK**: `GEMINI_API_KEY` / `GOOGLE_API_KEY` is read strictly inside `server.ts` (`POST /api/fakecall/reply`) and never bundled into `src/` or Android assets.
2. **Minimal Payload / No PII**: `requestOnlineFakeCallReply` transmits only `{ language, callerName, voiceGender, userUtterance, history }` (last 6 turns). It never sends GPS coordinates, phone numbers, contacts, or user identifiers.
3. **Clear Simulation Disclosure**: Both `FakeCallScheduler` (`ui.simulatedCallBanner`) and `IncomingCallOverlay` (`ui.fakeCallSimulatedBadge`) explicitly state that Fake Call is a simulated safety call and not a real cellular call.
4. **Microphone Consent**: Microphone permission is requested only when `startListening` runs after the user answers the call, and denied permission gracefully degrades to Quick Reply + on-screen dialogue without crashing or looping.

## Battery & Resource Controls
1. **No Background Services / Wake Locks**: Fake Call runs only while the overlay is visible; no persistent foreground service or `WAKE_LOCK` is held.
2. **Lifecycle & Visibility Cleanup**: Ending the call, declining, SOS activation (`sosAudioSuppressor`), or backgrounding (`visibilitychange === 'hidden'`) immediately cancels timers, removes native speech/TTS listeners, stops `SpeechRecognizer` / `TextToSpeech` / `Ringtone`, and calls `releaseAudioResources()` (releasing `AudioFocusRequest`).
