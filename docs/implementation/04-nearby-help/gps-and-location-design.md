# Bug 4: Nearby Help — GPS & Location Management Design

1. **Permission & Fresh Fix**: `requestFreshLocation()` checks Android/Browser location permissions, requests `ACCESS_FINE_LOCATION` when needed, and distinguishes `live_gps` vs `last_known` vs `permission_denied` / `disabled` / `unavailable`.
2. **Accuracy Transparency**: Displays `±XX m` in `map-gps-status`. When `accuracy > 500 m`, `MapScreen.tsx` displays `ui.nearbyLowAccuracyNotice` warning that results may be approximate.
3. **No Hardcoded City**: Coordinates are never defaulted to Hyderabad for nearby queries; `fetchRealNearbyHelpPlaces` rejects invalid/NaN coordinates.
4. **Haversine Distance**: Straight-line geodesic distance (`getDistanceKm`) is calculated from the user's actual coordinates and formatted in `m` / `km`.
