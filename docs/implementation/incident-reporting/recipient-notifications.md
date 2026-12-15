# Recipient Notifications

- `POST /api/incidents/:id/dispatch` notifies eligible recipients idempotently (`deduplicated: true` on repeats).
- `POST /api/incidents/:id/acknowledge` records recipient acknowledgment (`acknowledgedAt`, `displayName`).
- `EmergencyAlertPopup` deduplicates by event ID and provides `View Location`, `Send Message`, `I Can Help`, and `Dismiss`.
