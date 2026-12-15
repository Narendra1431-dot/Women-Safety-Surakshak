# Bug 4: Nearby Help — Security & Privacy

1. **No Secrets in Frontend/APK**: `GOOGLE_API_KEY` is read only inside `server.ts` (`process.env.GOOGLE_API_KEY`). `.env*` is gitignored.
2. **Input Validation**: `server.ts` and `location.service.ts` validate `latitude` (`-90..90`), `longitude` (`-180..180`), and clamp `radiusMeters` (`1000..25000`).
3. **No Coordinate Logging**: Neither `server.ts` nor `location.service.ts` logs raw user coordinates to console/diagnostics.
4. **No Fake Data**: Missing phone numbers display `Phone number unavailable`; no synthetic businesses or numbers are ever generated.
