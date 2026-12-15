# Bug 5: Smart Adaptive Battery Management — Regression Report (Bugs 1–4)

- **Bug 1 (Fake Call)**: Unmodified (`bug21-fakecall-conversation.test.tsx`, `bug18-fakecall-ringtone.test.tsx`).
- **Bug 2 (Global Multilingual)**: Preserved; 8 new `ui.battery*` keys verified across `en`, `te`, `hi`, `mr` by `scripts/check-i18n.mjs`.
- **Bug 3 (BLE Radar)**: Preserved dual-category classification, consent messaging, GATT ACK, and PHY probing; scan duty cycle adapts cleanly via `policy`.
- **Bug 4 (Nearby Help)**: Unmodified (`server-api.test.ts`, `nearby-502-recovery.test.tsx`, `bug20-nearby-all-places.test.tsx`).
