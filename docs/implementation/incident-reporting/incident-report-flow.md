# Incident Report Flow

- Supports full structured form (category, severity, safety status, date/time, title, description, GPS, attachments, voice transcript, anonymous toggle, community toggle, nearby Surakshak toggle) AND one-tap **Quick Report** (`data-testid="quick-report-btn"`).
- Immediate `<1s` UI feedback via `sendPhase` (`preparing` -> `sending` -> `sent_to_server` -> `delivered` / `failed`) with duplicate-click disabling (`disabled={isSubmitting}`).
