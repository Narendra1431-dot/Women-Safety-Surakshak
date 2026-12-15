# Nearby Help Performance (<5s Target)

- **Root Cause**: In-memory-only 60s cache + sequential `/api/nearby-help` -> native -> Overpass mirror loop -> 11 sequential Nominatim calls caused 10–25s delays.
- **Fix**:
  - Added 15-min persistent `localStorage` cache (`getCachedNearbyHelpPlaces`) rendering cached results in `<50ms` on open.
  - Added parallel fast-path emergency query (`Promise.any` across healthy Overpass mirrors, 4s timeout) emitting partial results via `onPartialResults` while full category retrieval completes.
  - Replaced sequential Nominatim fallback with parallel Photon OSM + parallel Nominatim fallback (`Promise.allSettled`).
