# Bug 4: Nearby Help — Provider Integration Design

- **Primary (APK standalone)**: OpenStreetMap Overpass API via native Android `HttpURLConnection` (`User-Agent: SurakshakWomenSafety/1.0`) across `lz4.overpass-api.de`, `z.overpass-api.de`, `overpass-api.de`, `overpass.private.coffee`, with 2-batch Overpass fallback.
- **Primary (Express backend when deployed)**: Google Places API (New) `searchNearby` ONLY when `GOOGLE_API_KEY` is configured on the server (using minimal `X-Goog-FieldMask`, never wildcard `*`), falling back to Overpass API.
- **Cost & Key Security**: Overpass is free under ODbL (`© OpenStreetMap contributors`); Google Places is billed per-request only if the operator configures `GOOGLE_API_KEY` on the backend. No API keys are bundled in the APK.
- **Normalized Model (`NearbyPlace`)**: `id`, `name`, `address`, `latitude`, `longitude`, `distanceKm`, `phoneNumber?`, `website?`, `openingHoursText?`, `category`, `source`, `attribution`, `retrievedAt`. Missing fields remain undefined.
