# Bug 4: Nearby Help — Integration Plan

1. Add `website`, `attribution`, `retrievedAt` to `NearbyPlace` in `src/types/location.types.ts`.
2. Add `PROVIDER_CIRCUITS` (3 failures / 60s), `IN_FLIGHT_NEARBY_REQUESTS`, and `getLastNearbyHelpMeta()` in `src/services/location.service.ts`.
3. Update `server.ts` `/api/nearby-help` with `LOCATION_INVALID`, `PROVIDER_RATE_LIMITED`, `PROVIDER_TIMEOUT`, `PROVIDER_UNAVAILABLE`, `NO_NEARBY_RESULTS`, `cached`, `retrievedAt`, and remove Nominatim POI search.
4. Wire `Cached`/`Live` and `accuracy > 500 m` warning in `MapScreen.tsx` + `en/te/hi/mr.json`.
5. Add tests in `tests/phase1/server-api.test.ts` and `tests/batch5/bug20-nearby-all-places.test.tsx`.
6. Run `check-i18n.mjs`, `tsc --noEmit`, full `vitest run`, `vite build`, `cap sync android`, Gradle `assembleRelease assembleDebug`, and `adb devices`.
