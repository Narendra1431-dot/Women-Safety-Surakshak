# Bug 4: Nearby Help — API Reliability & Circuit Breaker Design

1. **Circuit Breaker (`PROVIDER_CIRCUITS`)**: 3 consecutive failures (HTTP 429/5xx, HTML/XML error page, or timeout) open a 60-second circuit for that endpoint so public Overpass mirrors are not hammered.
2. **In-Flight Request Deduplication (`IN_FLIGHT_NEARBY_REQUESTS`)**: Concurrent requests for the same `(lat, lng, radius)` share one active promise.
3. **Scoped Cache (`NEARBY_CLIENT_CACHE` & `nearbyCache`)**: Keyed by `${lat.toFixed(3)}:${lng.toFixed(3)}:${radiusMeters}`, 60s client TTL / 120s server TTL, explicitly cleared on user **Refresh** (`clearNearbyHelpCache()`), and surfaced via `getLastNearbyHelpMeta()` (`Cached` vs `Live`).
4. **Machine-Readable Backend Error Codes**: `LOCATION_INVALID`, `PROVIDER_RATE_LIMITED`, `PROVIDER_TIMEOUT`, `PROVIDER_UNAVAILABLE`, `NO_NEARBY_RESULTS`.
