# Bug 4: Nearby Help — Root Cause Analysis

| # | Issue | Root Cause | File / Symbol | Fix |
|---|---|---|---|---|
| 1 | Historical HTTP 502 & Police-only results | Static Android APK returned HTML on `/api/nearby-help`; WebView `fetch()` stripped `User-Agent`; `overpass.kumi.systems` failed (`open64` DB error); `overpass-api.de` returned `502`/banned; Kotlin Nominatim fallback hit 1 req/s rate limit after `"police"`. | `SurakshakNativePlugin.kt`, `location.service.ts`, `server.ts` | Native `HttpURLConnection` with `User-Agent`, working Overpass mirrors (`lz4.overpass-api.de`, `z.overpass-api.de`), batched Overpass fallback, and removal of Nominatim POI search. |
| 2 | Missing machine-readable backend error codes | `/api/nearby-help` returned generic 400/503 without `LOCATION_INVALID`, `PROVIDER_RATE_LIMITED`, `PROVIDER_TIMEOUT`, `NO_NEARBY_RESULTS`. | `server.ts` (`/api/nearby-help`) | Added explicit `code` and `emptyReason: 'NO_NEARBY_RESULTS'` + `cached` / `retrievedAt` metadata. |
| 3 | Missing circuit breaker & request dedupe | Repeated failures hammered public Overpass mirrors; concurrent calls were not deduplicated. | `src/services/location.service.ts` | Added 3-failure / 60s `PROVIDER_CIRCUITS`, `IN_FLIGHT_NEARBY_REQUESTS`, and `getLastNearbyHelpMeta()`. |
| 4 | No low-accuracy GPS or cached-data notice | `MapScreen.tsx` did not surface `meta.cached` or `accuracy > 500m`. | `src/components/screens/MapScreen.tsx` | Wired `getLastNearbyHelpMeta()` (`Cached` vs `Live`) and `nearbyLowAccuracyNotice`. |
