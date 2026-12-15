# Known Limitations

1. Live Web Speech Recognition and Android `SpeechRecognizer` require browser/device speech service availability (and internet on devices without offline language packs); manual typing and original audio attachment remain available as fallbacks.
2. In-memory attachment/dispatch storage in `incident-backend.ts` should be backed by cloud object storage (S3/GCS/R2) + Firestore/PostgreSQL for multi-instance horizontal scaling.
3. Physical two-phone verification is pending until Android hardware is connected.
