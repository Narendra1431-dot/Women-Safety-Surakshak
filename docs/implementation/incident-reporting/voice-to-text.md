# Voice-to-Text

- Supports `en-IN`, `te-IN`, `hi-IN`, `mr-IN` via `transcriptionService`.
- Fixed `requestMicrophonePermission().granted` check and native `onSpeechResult` / `onSpeechError` listeners in `transcription.service.ts`.
- Transcript is inserted into the editable description field and stored as `VoiceTranscription` while preserving original audio attachments.
