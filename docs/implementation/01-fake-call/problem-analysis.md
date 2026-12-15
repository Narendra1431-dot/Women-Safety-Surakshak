# Bug 01: Fake Call — Problem Analysis

## Objective
Repair and upgrade only **Bug 01 (Fake Call)** in the Surakshak Women Safety Android application so that simulated incoming safety calls sound natural, support Male and Female voices, inherit the global app language (`en`, `te`, `hi`, `mr`), work both offline and online, optimize battery/audio resources, and preserve all existing Surakshak modules (`SOS`, `BLE Radar`, `Nearby Help`, `Safe Check-In`).

## Observed User-Facing Problems
1. **Robotic / Repetitive Conversation**: Regardless of casual user responses (e.g., `"Nothing much"`, `"Yes, I did"`), the caller looped back into safety-interrogation prompts (`"Are you okay?"`, `"Where are you now?"`, `"Why do you sound worried?"`).
2. **Missing Male & Female Voice Support**: Only female-pitched presets existed (`calm_guardian`, `firm_family`, `reassuring_friend`), and native Android `speakText` did not accept `pitch` or `voiceGender`.
3. **Broken Global Language Inheritance**: `IncomingCallOverlay` initialized `language` to hardcoded `'en'` instead of inheriting `i18n.language`, and several UI labels were hardcoded in English.
4. **No Online/Offline Hybrid Conversation**: No optional `/api/fakecall/reply` endpoint existed to enhance online natural dialogue with automatic offline fallback.
5. **Audio / Avatar Sync Edge Cases**: `handleRepeat` did not guard `isTtsSpeakingRef` or attach `onStart`/`onEnd` callbacks, and a fixed `4500ms` fallback timer could end `SPEAKING` prematurely for longer utterances.
