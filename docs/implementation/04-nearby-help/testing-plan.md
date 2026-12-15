# Bug 4: Nearby Help — Testing Plan

1. **Backend API (`tests/phase1/server-api.test.ts`)**: Verify `/api/nearby-help` rejects invalid coordinates with HTTP 400 + `LOCATION_INVALID`.
2. **Client Provider & Fallback (`tests/batch4/nearby-502-recovery.test.tsx`, `tests/batch5/bug20-nearby-all-places.test.tsx`)**:
   - HTTP 502 / 429 / HTML / Overpass `{"error": ...}` mirror fallback and Photon/Nominatim resilience.
   - All category mappings (`police`, `hospital`, `clinic`/`doctors`, `pharmacy`, `fire_station`, `grocery`, `bakery`, `restaurant`, `petrol_station`, `public_transport`, `women_help_centre`).
   - Invalid GPS rejection, `© OpenStreetMap contributors` attribution, low GPS accuracy warning (`> 500 m`), and `en/te/hi/mr` category translations.
3. **Full Regression & Builds**: `check-i18n.mjs`, `tsc --noEmit`, full `vitest run` (Bugs 1–4 + SOS + Check-In), `vite build`, `cap sync android`, Gradle `assembleRelease assembleDebug`.
