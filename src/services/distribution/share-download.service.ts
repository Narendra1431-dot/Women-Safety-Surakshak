import releaseJson from '@/constants/release.json';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';

export type ClientPlatform = 'android_native' | 'android_browser' | 'ios' | 'desktop';

export interface ReleaseMetadata {
  appName: string;
  applicationId: string;
  versionName: string;
  versionCode: number;
  releaseDate: string;
  releaseStatus: 'verified' | 'draft';
  buildType: 'release' | 'debug';
  minAndroidSdk: number;
  minAndroidVersion: string;
  targetAndroidSdk: number;
  supportedArchitectures: string[];
  officialWebsiteUrl: string;
  downloadPagePath: string;
  githubRepoUrl: string;
  githubReleasesUrl: string;
  apkDownloadUrl: string;
  apkFallbackApiPath: string;
  apkFileName: string;
  apkSizeBytes: number;
  apkSha256: string;
  aabAvailable: boolean;
  iosAppStoreUrl: string | null;
  iosStatus: 'published' | 'testflight' | 'pwa_available';
  releaseNotes: string[];
}

export const DEFAULT_RELEASE_METADATA: ReleaseMetadata = releaseJson as ReleaseMetadata;

export function detectClientPlatform(userAgent?: string): ClientPlatform {
  if (isAndroidNativeApp()) {
    return 'android_native';
  }
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string'
      ? navigator.userAgent
      : '');
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'ios';
  }
  if (/Android/i.test(ua)) {
    return 'android_browser';
  }
  return 'desktop';
}

export function isLocalOrDevOrigin(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|0\.0\.0\.0)(:\d+)?/i.test(url) ||
    /^capacitor:\/\//i.test(url);
}

/**
 * Returns the public HTTPS website URL, never exposing localhost or capacitor:// dev origins.
 */
export function getOfficialWebsiteUrl(metadata: ReleaseMetadata = DEFAULT_RELEASE_METADATA): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (origin.startsWith('https://') && !isLocalOrDevOrigin(origin)) {
      return origin;
    }
  }
  return metadata.officialWebsiteUrl;
}

export function getOfficialDownloadPageUrl(
  metadata: ReleaseMetadata = DEFAULT_RELEASE_METADATA,
): string {
  const base = getOfficialWebsiteUrl(metadata).replace(/\/+$/, '');
  const path = metadata.downloadPagePath.startsWith('/')
    ? metadata.downloadPagePath
    : `/${metadata.downloadPagePath}`;
  return `${base}${path}`;
}

export function buildShareMessage(metadata: ReleaseMetadata = DEFAULT_RELEASE_METADATA): string {
  const lines = [
    'SURAKSHAK — WOMEN SAFETY APP',
    '',
    'Your safety matters.',
    '',
    'Download Surakshak:',
    getOfficialDownloadPageUrl(metadata),
    '',
    'Android Download:',
    metadata.apkDownloadUrl,
  ];
  if (metadata.iosAppStoreUrl) {
    lines.push('', 'iOS Download:', metadata.iosAppStoreUrl);
  }
  return lines.join('\n');
}

export function buildWhatsAppShareUrl(
  metadata: ReleaseMetadata = DEFAULT_RELEASE_METADATA,
): string {
  return `https://wa.me/?text=${encodeURIComponent(buildShareMessage(metadata))}`;
}

export function buildTelegramShareUrl(
  metadata: ReleaseMetadata = DEFAULT_RELEASE_METADATA,
): string {
  const url = getOfficialDownloadPageUrl(metadata);
  const text = buildShareMessage(metadata);
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

export async function copyOfficialLink(
  metadata: ReleaseMetadata = DEFAULT_RELEASE_METADATA,
): Promise<boolean> {
  const url = getOfficialDownloadPageUrl(metadata);
  if (!url.startsWith('https://')) {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * The ONLY payload used for "Share App". It is constructed solely from the
 * approved release metadata: app name, approved description text, and the
 * official download URL embedded in the text.
 *
 * Deliberately contains NO `url` field (some Web Share targets unfurl it
 * into a link-preview card showing page/profile appearance), NO files, and
 * NO user/profile/Get-Up data — this function accepts no user input, so
 * personalization is impossible by construction.
 */
export function buildAppSharePayload(
  metadata: ReleaseMetadata = DEFAULT_RELEASE_METADATA,
): { title: string; text: string } {
  return {
    title: 'SURAKSHAK — WOMEN SAFETY APP',
    text: buildShareMessage(metadata),
  };
}

export type ShareAppOutcome =
  | { status: 'shared'; method: 'native' | 'web_share' }
  | { status: 'copied'; method: 'clipboard' }
  | { status: 'cancelled' }
  | { status: 'unavailable' };

export async function shareSurakshakApp(
  metadata: ReleaseMetadata = DEFAULT_RELEASE_METADATA,
): Promise<ShareAppOutcome> {
  const { title, text } = buildAppSharePayload(metadata);
  const url = getOfficialDownloadPageUrl(metadata);

  if (!url.startsWith('https://')) {
    return { status: 'unavailable' };
  }

  if (isAndroidNativeApp()) {
    try {
      const res = await SurakshakNative.shareText({ title, text });
      if (res.shared) {
        return { status: 'shared', method: 'native' };
      }
    } catch {
      // Fall through to Web Share / clipboard
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      // Text-only payload: no `url`, no `files` — nothing for the target app
      // to unfurl into a profile/Get-Up preview card.
      await navigator.share({ title, text });
      return { status: 'shared', method: 'web_share' };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { status: 'cancelled' };
      }
    }
  }

  const copied = await copyOfficialLink(metadata);
  if (copied) {
    return { status: 'copied', method: 'clipboard' };
  }

  return { status: 'unavailable' };
}

export function validateReleaseMetadata(
  candidate: Partial<ReleaseMetadata> | null | undefined,
  minAcceptedVersionCode = 1,
): { valid: boolean; reason?: string } {
  if (!candidate || typeof candidate !== 'object') {
    return { valid: false, reason: 'missing_metadata' };
  }
  if (candidate.buildType !== 'release' || candidate.releaseStatus !== 'verified') {
    return { valid: false, reason: 'unverified_or_debug_build' };
  }
  if (typeof candidate.versionCode !== 'number' || candidate.versionCode < minAcceptedVersionCode) {
    return { valid: false, reason: 'older_or_invalid_version' };
  }
  if (
    typeof candidate.apkDownloadUrl !== 'string' ||
    !candidate.apkDownloadUrl.startsWith('https://')
  ) {
    return { valid: false, reason: 'invalid_apk_url' };
  }
  if (
    typeof candidate.apkSha256 !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(candidate.apkSha256)
  ) {
    return { valid: false, reason: 'invalid_checksum' };
  }
  if (typeof candidate.apkSizeBytes !== 'number' || candidate.apkSizeBytes <= 0) {
    return { valid: false, reason: 'invalid_size' };
  }
  return { valid: true };
}

export async function fetchLatestReleaseMetadata(
  fallback: ReleaseMetadata = DEFAULT_RELEASE_METADATA,
): Promise<ReleaseMetadata> {
  if (typeof fetch !== 'function') {
    return fallback;
  }
  try {
    const res = await fetch('/api/release/latest', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as Partial<ReleaseMetadata>;
    const check = validateReleaseMetadata(data, fallback.versionCode);
    if (!check.valid) return fallback;
    return data as ReleaseMetadata;
  } catch {
    return fallback;
  }
}

export function formatApkSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2)} MB`;
}

export async function verifyDownloadUrlReachable(url: string): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}
