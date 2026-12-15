# Attachment Storage

- Validates MIME types (`image/*`, `video/*`, `audio/*`, `application/pdf`, `text/plain`, `text/csv`) and max sizes (`<= 20 MB`).
- `POST /api/incidents/:id/attachments` stores private attachments with a random 16-byte `accessToken` (`tokenExpiresAt = 30 min`).
- `GET /api/incidents/:id/attachments/:attId?token=...` enforces owner/recipient authorization (`403` otherwise) and expiration (`410` after expiry).
