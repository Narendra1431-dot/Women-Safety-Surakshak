# Testing Plan

- **Automated Tests (`tests/batch5/nearby-emergency-comm.test.tsx`)**:
  - Real Express HTTP server tests for BLE token resolution, connection consent (`403` before accept), idempotent messaging, blocking (`403`), SOS recipient delivery, `403` unauthorized location read, `I Can Help` acknowledgment, and `410` after SOS end.
  - Offline queue persistence & clearing.
  - Duplicate incoming SOS popup prevention and 4-language `EmergencyAlertPopup` rendering (`en`, `te`, `hi`, `mr`).
- **Regression & Build Pipeline**: `check-i18n.mjs`, `tsc --noEmit`, full `vitest run`, `vite build`, `capacitor sync android`, Gradle `assembleRelease assembleDebug`.
