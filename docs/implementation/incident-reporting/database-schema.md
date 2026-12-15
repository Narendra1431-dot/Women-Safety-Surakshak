# Database Schema

- `IncidentCommBackendState`: `attachments` (`PrivateAttachmentRecord`), `dispatches` (`IncidentDispatchRecord`), `messages` (`IncidentMessageRecord`).
- `SafetyStore`: `IncidentReport` with `attachments`, `voiceTranscriptions`, `severity`, `safetyStatus`, `quickReport`, and `communityPostId`.
