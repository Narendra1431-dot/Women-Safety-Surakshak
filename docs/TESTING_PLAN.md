# SURAKSHAK — Testing Plan

## 1. Automated Verification Gates (Per Phase)

Every phase must pass:
1. TypeScript typecheck: `tsc --noEmit` (0 errors)
2. Unit & Component tests: `vitest run` (100% pass, no skipped assertions)
3. Production bundle build: `vite build` (0 errors)
4. Backend endpoint smoke tests (Express API validation & error handling)

## 2. Emergency Failure-Mode Test Matrix

| Scenario | Expected Behaviour |
|---|---|
| **No Internet** | SOS `tel:`/`sms:` handoff still works; incident reports queue offline (`queued_offline`) and sync on reconnect. |
| **No GPS / Permission Denied** | Clear status shown; SOS message states GPS unavailable instead of faking Mumbai coordinates. |
| **No Contacts Configured** | SOS warns user, offers quick 112/1091 helpline call, and logs outcome honestly (`no_contacts`). |
| **Duplicate SOS Trigger** | Idempotency/cooldown lock prevents duplicate SOS dispatches within active window. |
| **Browser SMS Handoff** | Opens `sms:` URI draft; records status as `handoff_opened` / `draft_requested`, never `delivered`. |
| **Invalid Phone Input** | Rejected by `validateIndianPhone` with clear localized validation error. |
| **Incident Delete** | Requires explicit confirmation before removal. |
| **Offline Sync Failure** | Retries with backoff; preserves local record without data loss. |
| **Safe Check-In Stale/Inaccurate GPS** | Fixes >50m accuracy or >120s age are filtered without advancing or resetting stationary detection. |
| **Safe Check-In Missing Response** | Repeats reminders; never escalates unless `autoEscalateConsent` was explicitly accepted; enforces 60s escalation cooldown. |
