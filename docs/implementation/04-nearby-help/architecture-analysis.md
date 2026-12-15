# Bug 4: Nearby Help — Architecture Analysis

```
MapScreen.tsx (GPS Status, Accuracy Warning, Cached/Live Badge, Category Filters, Map + Synced List)
  │
  ▼  location.service.ts (IN_FLIGHT_NEARBY_REQUESTS dedupe, PROVIDER_CIRCUITS, NEARBY_CLIENT_CACHE)
  ├── 1. Backend Proxy: GET /api/nearby-help (server.ts)
  │     ├── Google Places API (New) — only if server GOOGLE_API_KEY configured
  │     └── OpenStreetMap Overpass API (lz4, z, main, private.coffee)
  ├── 2. Android Native: SurakshakNative.fetchNearbyPlacesNative (User-Agent, 45s readTimeout, 2-batch fallback)
  └── 3. Browser Direct: Overpass -> Nominatim/Photon fallback (tests/offline-mirror resilience)
```
