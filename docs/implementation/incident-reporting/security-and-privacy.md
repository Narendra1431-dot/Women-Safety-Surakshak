# Security and Privacy

- All `/api/incidents/*` endpoints enforce `resolveAuthenticatedUserId` (`Bearer` token in production).
- Private attachments are never exposed via public URLs (`403` for unauthorized users, `410` after 30-min token expiry).
- Never collects IMEI, IMSI, SIM serial, MAC address, or Advertising ID.
