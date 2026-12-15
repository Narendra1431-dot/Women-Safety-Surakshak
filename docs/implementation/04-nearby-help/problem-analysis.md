# Bug 4: Nearby Help — Problem Analysis

## Objective
Ensure **Nearby Help (Surrounding Locations)** reliably detects the user's real GPS location, retrieves genuine nearby emergency & essential places (`Police Stations`, `Hospitals`, `Clinics`, `Pharmacies`, `Fire Stations`, `Ambulance`, `Women Help Centres`, `Groceries`, `Shops`, `Bakeries`, `Restaurants`, `Petrol Stations`, `Public Transport`), handles API failures with machine-readable error codes, never fabricates locations/numbers, and preserves Bugs 1–3.

## Remaining Gaps Identified in Audit
1. **Opaque Error Codes on `/api/nearby-help`**: Invalid coordinates returned 400 without `code: 'LOCATION_INVALID'`, and upstream failures returned generic `UPSTREAM_UNAVAILABLE` without distinguishing `PROVIDER_RATE_LIMITED` / `PROVIDER_TIMEOUT` / `PROVIDER_UNAVAILABLE`.
2. **Nominatim POI Fallback in `server.ts`**: `server.ts` still invoked `fetchFromNominatim` for bulk category searches, violating Nominatim's 1 req/sec usage policy.
3. **Missing Client Circuit Breaker & In-Flight Deduplication**: `location.service.ts` lacked per-endpoint circuit breakers and concurrent request deduplication.
4. **Missing Cache & Low-Accuracy GPS Indicators**: `MapScreen.tsx` did not indicate cached vs live data (`cached` / `retrievedAt`) or warn on coarse GPS fixes (`accuracy > 500 m`).
