# Bug 2: Global Dynamic Multilingual System — Testing Plan

1. **Translation Validation (`node scripts/check-i18n.mjs`)**: Verify JSON validity, 0 missing/extra keys, and 0 `{{placeholder}}` mismatches across `en`, `te`, `hi`, `mr`.
2. **Unit & Integration Tests (`vitest run`)**:
   - `tests/utils/i18n.test.ts`: Key parity, non-empty strings, placeholder parity, `en -> te -> hi -> mr -> en` switching, `localStorage` persistence, obsolete TTS cancellation, invalid locale fallback, and startup restoration.
   - `tests/batch5/bug21-fakecall-conversation.test.tsx`: Fake Call global language inheritance & conversation localization.
   - `tests/batch4/manual-12-bugs.test.tsx` & `tests/batch5/bug20-nearby-all-places.test.tsx`: Multi-screen localization in `en`, `te`, `hi`, `mr`.
3. **Build Pipeline**: `tsc --noEmit`, `vite build`, `cap sync android`, Gradle `assembleRelease assembleDebug`.
