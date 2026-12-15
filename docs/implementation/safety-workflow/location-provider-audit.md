# Location Provider Audit

- Primary: `/api/nearby-help` (Google Places when configured + Overpass proxy) & `SurakshakNative.fetchNearbyPlacesNative` on Android.
- Direct Browser/Fallback: Healthy Overpass API mirrors with circuit breaker (3 failures -> 60s open), parallel Photon OSM (`photon.komoot.io`), and bounded parallel Nominatim fallback only when Overpass and Photon return 0 results.
- Never fabricates places, distances, addresses, or phone numbers.
