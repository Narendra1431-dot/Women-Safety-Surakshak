# SURAKSHAK — Security & Privacy Specification

## 1. Core Principles

1. **No Fabricated Emergency Telemetry**: Never fake SMS delivery, GPS coordinates, nearby facility phone numbers, peer devices, or audio recording completion.
2. **No Hardcoded Personal Data in Production**: Remove demo profiles (`Ananya Sharma`), demo phone numbers (`+919876543210`), and hardcoded coordinates (`19.076, 72.8777` Mumbai) from production emergency flows.
3. **Least-Privilege & Ownership**: Users can only read, edit, or delete their own incident reports, SOS logs, recordings, and emergency contacts.
4. **Explicit Consent**: Required before automatic Safe Check-In escalation (`autoEscalateConsent` + `consentAcceptedAt`), Safety Radar discovery/broadcast, and microphone audio recording. Missing a check-in response never triggers auto-escalation without prior explicit user consent.
5. **Check-In Location Minimization**: Users can disable GPS coordinate inclusion (`locationSharingEnabled: false`) in Safe Check-In escalations; inaccurate (>50m) or stale (>120s) GPS fixes are rejected.

## 2. Application Security Controls

- **Input Validation**: All API payloads and client forms validated with `zod` schemas and strict length/format bounds.
- **Rate Limiting**: Express rate limiting on `/api/*` endpoints to prevent abuse and DoS.
- **Secret Management**: API keys (`GOOGLE_API_KEY`, `GEMINI_API_KEY`) live exclusively in server environment variables; never exposed in client bundles. Client-side Google Maps keys (Phase 3) must be HTTP-referrer / package-restricted.
- **Transport & Storage**: HTTPS in production; AES-GCM + HMAC for Safety Radar payloads; SHA-256 PIN hashing (`pin.utils.ts`) for Calculator Disguise.
- **Privacy Redaction**:
  - Phone numbers masked in UI (`maskPhone`).
  - Community posts do not publish exact GPS coordinates by default.
  - Incident reports support anonymous submission.
  - National helplines (`112`, `108`, `101`, `104`) are kept separate from facility contact numbers.
