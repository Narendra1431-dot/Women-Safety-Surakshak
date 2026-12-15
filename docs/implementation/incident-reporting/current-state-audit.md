# Current State Audit

- `attachmentService` and `transcriptionService` existed in `src/services/` but had zero callers in `SafetyToolsScreens.tsx`.
- `transcriptionService` listened for non-existent `onSpeechRecognitionResult` events and checked `!hasPerm` instead of `!hasPerm?.granted`.
- `server.ts` `/api/incidents` lacked private attachment storage, signed time-limited tokens, recipient dispatch, acknowledgments, and voice/text replies.
