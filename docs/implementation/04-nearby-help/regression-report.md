# Bug 4: Nearby Help — Regression Report (Bugs 1–3)

- **Bug 1 (Fake Call)**: Unmodified; `bug21-fakecall-conversation.test.tsx` and `bug18-fakecall-ringtone.test.tsx` executed in full Vitest run.
- **Bug 2 (Global Multilingual System)**: Preserved `LANGUAGE_OPTIONS` & `i18n/index.ts`; added 3 `ui.nearby*` keys across all 4 locales verified by `node scripts/check-i18n.mjs`.
- **Bug 3 (BLE Radar)**: Unmodified; `ble-radar-protocol.test.ts` and `radar.test.tsx` executed in full Vitest run.
- **SOS & Safe Check-In**: Unmodified; `sos-and-incidents.test.ts` and `checkin.engine.test.ts` executed in full Vitest run.
