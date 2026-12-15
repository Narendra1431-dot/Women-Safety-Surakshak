# Bug 03: Advanced BLE Radar System — Testing Plan

1. **BLE Protocol & Dual-Category Tests (`tests/batch5/ble-radar-protocol.test.ts`)**:
   - Payload signing/tamper rejection, replay protection, 20-byte MTU chunking/reassembly, ACK parsing.
   - `DISCOVERED -> SENDING -> RECEIVED vs ACKNOWLEDGED -> FAILED` and Bluetooth OFF state transitions.
   - `normal_bluetooth` (grey `bg-slate-500`) vs `surakshak_user` (blue `bg-blue-600` / green `bg-forest-green`) classification and consent-based messaging guard.
2. **Radar UI & Regression Tests (`tests/components/radar.test.tsx`)**:
   - 5-tab preservation, zero fabricated peers, Bluetooth OFF / unsupported states, honest ACK states.
3. **Bug 01 & Bug 02 Regression**:
   - Full `vitest run` across all 33 test files + `node scripts/check-i18n.mjs` + `tsc --noEmit`.
4. **Build Pipeline**: `vite build`, `cap sync android`, Gradle `assembleRelease assembleDebug`.
