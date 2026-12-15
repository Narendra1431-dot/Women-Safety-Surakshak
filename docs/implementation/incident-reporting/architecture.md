# Architecture — Instant Emergency Incident Report & Multimodal Communication

- **Frontend UI**: `IncidentReportScreen` (`src/components/screens/SafetyToolsScreens.tsx`) + `RadarScreen` (`src/components/screens/RadarScreen.tsx`) + `EmergencyAlertPopup` (`src/components/radar/EmergencyAlertPopup.tsx`).
- **Services**:
  - `attachmentService` (`src/services/attachment/attachment.service.ts`): MIME/size validation (`photo`, `video`, `audio`, `document`, `voice_note`), preview, voice-note recording.
  - `transcriptionService` (`src/services/transcription/transcription.service.ts`): Web Speech API + native `SurakshakNativePlugin` (`onSpeechResult` / `onSpeechError`) in `en`, `te`, `hi`, `mr`.
  - `incident-comm.service.ts` (`src/services/incident/incident-comm.service.ts`): Structured message formatter, private attachment upload, recipient dispatch, voice/text reply.
- **Backend**: `createIncidentCommRouter` (`src/services/incident/incident-backend.ts`) mounted at `/api/incidents` in `server.ts`.
