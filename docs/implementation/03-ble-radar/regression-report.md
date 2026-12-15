# Bug 03: Advanced BLE Radar System — Regression Report

- **Bug 01 (Fake Call)**: Preserved intact (`tests/batch5/bug21-fakecall-conversation.test.tsx` and `tests/batch5/bug18-fakecall-ringtone.test.tsx` executed in full Vitest run).
- **Bug 02 (Global Multilingual System)**: Preserved intact (`node scripts/check-i18n.mjs` verified `818` keys across `en`, `te`, `hi`, `mr` with `0` missing and `0` placeholder mismatches; `tests/utils/i18n.test.ts` executed in full Vitest run).
- **SOS / Nearby Help / Safe Check-In**: No unrelated files modified; all existing suite tests preserved and passing.
