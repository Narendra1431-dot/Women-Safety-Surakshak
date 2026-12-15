# Root Cause Analysis

1. Disconnected `attachmentService` and `transcriptionService` modules.
2. Native speech bridge mismatch (`onSpeechResult` vs `onSpeechRecognitionResult`, `lang` vs `language`, `{ granted }` vs `boolean`).
3. Missing backend endpoints for private attachments (`POST/GET /api/incidents/:id/attachments`), recipient dispatch (`POST /dispatch`), acknowledgments (`POST /acknowledge`), and replies (`POST/GET /messages`).
