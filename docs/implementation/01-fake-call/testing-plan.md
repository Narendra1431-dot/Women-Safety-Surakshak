# Bug 01: Fake Call — Testing Plan

## Automated Tests (`Vitest`)
1. **Conversation Engine (`tests/batch5/bug21-fakecall-conversation.test.tsx`)**:
   - 20 consecutive exchanges with zero repeated lines in `en`, `te`, `hi`, `mr`.
   - Casual conversation flow (`Nothing much` -> breakfast/lunch -> `Yes, I did` -> `Had dosa and tea`) without safety-question looping.
   - Empty/unclear input capped at 3 distinct prompts; silence timeouts capped at 2 distinct prompts.
   - Session reset clears `history` and `greetingPlayed`.
2. **UI, Voice & Global Language (`tests/batch5/bug21-fakecall-conversation.test.tsx`)**:
   - Inheriting global `i18n.language` (`te`) updates overlay badge, avatar state label, and Answer/Decline buttons.
   - Switching between Female and Male voice profiles updates active voice selection.
   - Rapid double-tap Quick Reply deduplication and mid-call language switching without losing history.
3. **Online / Offline Hybrid (`tests/batch5/bug21-fakecall-conversation.test.tsx`)**:
   - Uses `/api/fakecall/reply` when online (`200 JSON`) and falls back to offline engine on `503`/error.
4. **Ringtone & Audio Lifecycle (`tests/batch5/bug18-fakecall-ringtone.test.tsx`)**:
   - Ring Immediately starts ringtone without delay; Answer/Decline/End Call/SOS activation stops ringtone and suppresses TTS.

## Build & Regression Verification
- `node ./node_modules/typescript/bin/tsc --noEmit`
- `node ./node_modules/vitest/vitest.mjs run` (full suite)
- `node ./node_modules/vite/bin/vite.js build`
- `node ./node_modules/@capacitor/cli/bin/capacitor sync android`
- Gradle `assembleDebug` & `assembleRelease`
