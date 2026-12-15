# Bug 4: Nearby Help — Reference Repositories & Official Docs

| Reference | URL | License | Usage & Decision |
|---|---|---|---|
| **Nominatim** | `https://github.com/osm-search/Nominatim` & `https://operations.osmfoundation.org/policies/nominatim/` | GPL-3.0 / Apache-2.0 / GPL-2.0 | **Researched**: Restricted strictly to destination geocoding (`searchDestinations`), **not** bulk POI category searches. |
| **Overpass API** | `https://github.com/drolbr/Overpass-API` & `https://dev.overpass-api.de/overpass-doc/en/` | AGPL-3.0 | **Adopted query patterns**: Node/way queries (`out center 300`), explicit timeouts, circuit breaker, and ODbL attribution (`© OpenStreetMap contributors`). |
| **Leaflet** | `https://github.com/Leaflet/Leaflet` | BSD-2-Clause | **Researched**: Kept existing lightweight custom tile + interactive SVG/DOM pin viewport in `MapScreen.tsx` to preserve bundle size & Android WebView touch behavior. |
| **OSRM Backend** | `https://github.com/Project-OSRM/osrm-backend` | BSD-2-Clause | **Already integrated** via `fetchRouteSummary()` (`router.project-osrm.org`) with honest `direct_fallback`. |
| **Google Maps Services & Places Docs** | `https://github.com/googlemaps/google-maps-services-java` & `https://developers.google.com/maps/documentation/places/web-service/overview` | Apache-2.0 (SDK) / Commercial | **Server-side only**: `GOOGLE_API_KEY` read strictly in `server.ts` with explicit `X-Goog-FieldMask` (no wildcard `*`). Never added Java SDK to Node backend. |
| **Android Location Docs** | `https://developer.android.com/develop/sensors-and-location/location/permissions` & `retrieve-current` | Apache-2.0 | **Adopted**: Runtime fine/coarse permission checks, stale/last_known labeling, accuracy reporting. |
| **OSM Copyright** | `https://www.openstreetmap.org/copyright` | ODbL | **Adopted**: `attribution: '© OpenStreetMap contributors'` on OSM `NearbyPlace` items. |
