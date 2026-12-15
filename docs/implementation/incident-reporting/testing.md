# Testing

- `tests/batch5/incident-multimodal.test.tsx` (3 suites): private attachment MIME/size validation, signed token access (`200` recipient / `403` outsider), idempotent dispatch, ack, voice+text reply, `formatIncidentSummaryMessage`, and `IncidentReportScreen` Quick Report + Voice-to-Text + Multimedia UI.
- Full Vitest suite: `41` test files passed (`41`), `248` tests passed (`248`).
