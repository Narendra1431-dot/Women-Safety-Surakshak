# Bug 4: Nearby Help — Files Modified

| File | Previous Behavior | New Behavior |
|---|---|---|
| `src/types/location.types.ts` | `NearbyPlace` lacked `website`, `attribution`, `retrievedAt`. | Added optional `website`, `attribution`, `retrievedAt` fields. |
| `src/services/location.service.ts` | No circuit breaker, no in-flight dedupe, no `getLastNearbyHelpMeta()`, no OSM attribution. | Added `PROVIDER_CIRCUITS`, `IN_FLIGHT_NEARBY_REQUESTS`, `getLastNearbyHelpMeta()`, `website`, `attribution`, `retrievedAt`. |
| `server.ts` | `/api/nearby-help` returned generic 400/503 and called Nominatim POI loop. | Returns `LOCATION_INVALID`, `PROVIDER_RATE_LIMITED`, `PROVIDER_TIMEOUT`, `PROVIDER_UNAVAILABLE`, `NO_NEARBY_RESULTS`, `cached`, `retrievedAt`; removed Nominatim POI search. |
| `src/components/screens/MapScreen.tsx` | Did not show Cached/Live badge or low-accuracy GPS notice. | Displays `Cached`/`Live` meta and `ui.nearbyLowAccuracyNotice` when `accuracy > 500 m`. |
| `src/i18n/locales/{en,te,hi,mr}.json` | Missing `nearbyCachedBadge`, `nearbyLiveBadge`, `nearbyLowAccuracyNotice`. | Added all 3 keys across `en`, `te`, `hi`, `mr`. |
| `tests/phase1/server-api.test.ts` | Tested `/health`, `/sos/events`, `/incidents`. | Added `/api/nearby-help` `LOCATION_INVALID` 400 validation test. |
| `tests/batch5/bug20-nearby-all-places.test.tsx` | Tested fallback, sorting, categories, radius. | Added OSM attribution check and `accuracy > 500 m` low-accuracy GPS warning test. |
