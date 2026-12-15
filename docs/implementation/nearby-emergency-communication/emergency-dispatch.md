# Emergency Dispatch

- Triggering Emergency SOS runs Channel A (`broadcastSosToNearbyUsers` -> `POST /api/radar/sos`) asynchronously alongside Channel B (existing emergency-contact SMS and primary call), ensuring SOS is never blocked by BLE or backend latency.
- Eligible recipients (accepted connections + opt-in nearby discoverable users within 10 km, excluding blocked users) receive a localized emergency message, real-time `sos_alert` SSE event, and `EmergencyAlertPopup`.
- Recipients can click `View Location`, `Send Message`, `I Can Help` (`POST /api/radar/sos/:id/acknowledge`), or `Dismiss`.
