# Security and Integrity

- All public download and website URLs enforce `https://` (`getOfficialWebsiteUrl`, `validateReleaseMetadata`).
- Debug APKs are never served by `/api/download/latest.apk` or accepted by `validateReleaseMetadata` (`buildType !== 'release'`).
- SHA-256 (`4e99a8c65eb17d475a13d76203f40d71b39fb4050429dadabdcf030e6b5f48c7`) is computed directly from the final signed `app-release.apk`.
- APK signature is verified via `apksigner` (Scheme v2 + v3, RSA-2048). No secrets or keystores are committed to Git.
