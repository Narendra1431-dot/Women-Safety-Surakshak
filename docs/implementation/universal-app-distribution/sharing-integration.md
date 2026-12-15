# Sharing Integration

- Added **Option A — Share Surakshak** to `ProfileScreen` (`src/components/screens/ProfileAndSettingsScreens.tsx`) and sharing controls to `DownloadScreen`.
- `shareSurakshakApp()` uses `SurakshakNative.shareText` on Android native, `navigator.share` on supported mobile/desktop browsers (handling `AbortError` cleanly), and `navigator.clipboard.writeText` fallback.
- Also provides direct WhatsApp (`https://wa.me/?text=...`) and Telegram (`https://t.me/share/url?...`) share links using the official HTTPS download URL (never `localhost` or `capacitor://`).
