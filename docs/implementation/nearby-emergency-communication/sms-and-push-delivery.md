# SMS and Push Delivery

- **Channel A (In-App + Push)**: `POST /api/radar/sos` delivers in-app emergency messages (`sent` / `delivered` tracked honestly via active SSE delivery) and dispatches FCM push via `firebase-admin/messaging` to registered tokens (`POST /api/radar/push-token`) when Firebase Admin is configured.
- **Native Android Notification**: `SurakshakNativePlugin.showEmergencyNotification` uses channel `surakshak_sos_alerts` with `VISIBILITY_PRIVATE` so lock screens show a privacy-safe preview without exposing GPS coordinates.
- **Channel B (SMS)**: Preserves existing `SurakshakNative.sendDirectSms` / SMS composer fallback for configured emergency contacts; never silently SMSs nearby Radar users.
