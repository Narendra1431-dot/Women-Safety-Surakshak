# SURAKSHAK — System Architecture

## 1. High-Level Overview

SURAKSHAK is a cross-platform women-safety platform targeting:
1. **Web Application** (React 19 + TypeScript + Vite + Tailwind CSS + Zustand + i18next)
2. **Android Application** (Capacitor / Native Kotlin plugins for Calling, SMS, Foreground Location/Check-In Service, BLE GATT Radar, SQLite)
3. **Backend API & Real-Time Server** (Node.js + Express + TypeScript, REST + WebSocket)
4. **Offline-First Storage & Cloud Sync** (IndexedDB on Web, SQLite on Android, Firebase Auth + Cloud Firestore)

## 2. Frontend Layer (`src/`)

- **Screens (`src/components/screens/`)**: Home (SOS & quick actions), Map & Nearby Help, Safety Radar, Community & Info Hub, Profile & Settings, Safety Tools (Contacts, Incident Report, Safe Check-In, SMS History, Audio Recording), Tracking (Live Location, Safe Journey), Calculator Disguise.
- **State (`src/stores/`)**: Zustand stores (`auth`, `user`, `sos`, `safety`, `location`, `radar`, `disguise`) backed by persistent local storage (migrating from `localStorage` to IndexedDB in Phase 9).
- **Services (`src/services/`)**: Location/GPS service, Web Audio Siren service, Radar Mesh & Crypto services, API client services.
- **Localization (`src/i18n/`)**: `i18next` supporting `en`, `hi`, `mr`, and `te` (Phase 7).

## 3. Backend Layer (`server.ts`)

- Express server on port `3000` serving:
  - Static/Vite SPA assets
  - `/api/health` — service health & capability status
  - `/api/nearby-help` — Google Places API (New) with Overpass fallback
  - `/api/sos/events` — SOS event logging, idempotency check, and SMS status tracking (Phase 1)
  - `/api/incidents` — Incident report CRUD & sync endpoints with ownership checks (Phase 1)
  - `/api/checkin/sessions` & `/api/checkin/escalations` — Safe Check-In session & deduplicated escalation logging (Phase 2; in-memory until Phase 9; `x-user-id` is temporary until Firebase Auth)
- Input validation via `zod`, per-IP rate limiting, and security headers.

## 4. Platform Honesty & Capability Boundaries

- **Web Browser**: Cannot silently send SMS in background or run guaranteed background GPS monitoring when tab is closed. Web uses `tel:` and `sms:` URI handoffs and explicitly labels SMS drafts as `handoff_opened` / `draft_requested` rather than `delivered`.
- **Android Native**: Uses native intents/APIs with explicit runtime permissions, foreground service notifications for Safe Check-In, and native BLE GATT for Safety Radar.
