# Architecture — Integrated Safety Workflow

1. **Module 1 (Nearby Help <5s)**: Cache-first persistent `localStorage` (`surakshak_nearby_cache_v1`) + parallel fast-path Overpass emergency query (`Promise.any`, 4s timeout) + full all-category enrichment (`src/services/location.service.ts` + `src/components/screens/MapScreen.tsx`).
2. **Module 2 (Primary & Secondary Emergency Contacts)**: Ordered contact resolution (`Primary` -> `Secondary`), bounded SMS retry, and Primary -> Secondary fallback call policy (`src/services/sos/contact-automation.service.ts` + `src/App.tsx`).
3. **Module 3 (Incident Report -> Community Feed)**: Backend-confirmed incident publication to `POST /api/community/posts` + real-time `/api/community/stream` SSE updates (`src/services/community/community-backend.ts`, `src/services/community/community-feed.service.ts`, `SafetyToolsScreens.tsx`, `CommunityAndInfoScreens.tsx`).
4. **Independence Guarantee**: Nearby Help and Community Feed run asynchronously and never block Emergency SOS dispatch.
