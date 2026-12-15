# SMS Delivery

- `sendSmsWithBoundedRetry()` dispatches to all SMS-enabled Primary, Secondary, and personal contacts via `SurakshakNative.sendDirectSms` (with max 1 bounded retry for failed recipients only, preventing duplicate sends to already-accepted recipients).
- Falls back to `openSmsComposer` if `SEND_SMS` permission is denied or outside Android native.
- Delivery status (`SENDING`, `SENT`, `DELIVERY_CONFIRMED`, `FAILED`, `PERMISSION_REQUIRED`, `USER_ACTION_REQUIRED`) is tracked strictly from real Android `SmsManager` broadcast callbacks.
