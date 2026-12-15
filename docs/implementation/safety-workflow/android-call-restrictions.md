# Android Call Restrictions

- `executePrimarySecondaryCallPolicy` tries Primary first using `executePrimaryCallOnce` (which respects `CALL_PHONE` permission and falls back to Android `ACTION_DIAL` handoff when `CALL_PHONE` is not granted).
- If Primary call initiation fails (`FAILED` / `DEVICE_UNSUPPORTED` / `dialer_unavailable` / `invalid_number`), it automatically falls back to Secondary.
- Never claims a call was answered or connected when only `ACTION_CALL` or the dialer was opened.
