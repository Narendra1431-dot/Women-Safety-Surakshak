# Permissions

- Location: `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` (requested cleanly with permission-denied UI fallback).
- SMS & Call: `SEND_SMS` (`sendDirectSms` with composer fallback) and `CALL_PHONE` (`placeDirectCall` with `ACTION_DIAL` fallback).
- No new dangerous permissions added.
