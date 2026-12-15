# Bug 01: Fake Call — Integration Plan

1. **Native Android Layer (`SurakshakNativePlugin.kt` & `surakshak-native.ts`)**:
   - Extend `speakText` with optional `pitch` and `voiceGender` (`female` | `male`).
   - Add `applyTtsVoiceForGender` using installed Android `TextToSpeech.voices` with pitch fallback (`0.6f..1.6f`).
2. **Conversation Engine (`fakecall.conversation.ts`)**:
   - Add Female & Male voice profiles (`calm_guardian`, `reassuring_friend`, `calm_brother`, `firm_father`).
   - Add casual human conversation topics across `en`, `te`, `hi`, `mr` with strict anti-repetition (`usedReplyKeys`, `usedLines`).
   - Add `requestOnlineFakeCallReply` with 3.5s timeout and seamless offline fallback.
3. **Optional Backend Endpoint (`server.ts`)**:
   - Add `POST /api/fakecall/reply` backed by server-side `GEMINI_API_KEY` / `GOOGLE_API_KEY` when configured; otherwise return `503 { fallback: true }`.
4. **UI & Localization (`FakeCallOverlays.tsx` & `src/i18n/locales/*.json`)**:
   - Inherit and sync global `i18n.language`.
   - Add Female/Male selector in `FakeCallScheduler` and `IncomingCallOverlay` with gender-aware SVG avatar.
   - Localize all Fake Call labels and fix `handleRepeat` + proportional `speakTimerRef` timeout.
5. **Verification**:
   - Add unit + integration tests in `tests/batch5/bug21-fakecall-conversation.test.tsx`.
   - Run `tsc --noEmit`, full `vitest`, `vite build`, `cap sync android`, and Gradle `assembleDebug` + `assembleRelease`.
