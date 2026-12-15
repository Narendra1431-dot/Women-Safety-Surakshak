import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Globe,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  copyOfficialLink,
  DEFAULT_RELEASE_METADATA,
  detectClientPlatform,
  fetchLatestReleaseMetadata,
  formatApkSize,
  type ReleaseMetadata,
  shareSurakshakApp,
} from '@/services/distribution/share-download.service';

interface DownloadScreenProps {
  onBack?: () => void;
}

export function DownloadScreen({ onBack }: DownloadScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const [release, setRelease] = useState<ReleaseMetadata>(DEFAULT_RELEASE_METADATA);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const platform = detectClientPlatform();

  useEffect(() => {
    let active = true;
    void fetchLatestReleaseMetadata(DEFAULT_RELEASE_METADATA).then((meta) => {
      if (active) setRelease(meta);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAndroidDownload = async (): Promise<void> => {
    setDownloadError(null);
    setIsDownloading(true);
    try {
      const targetUrl =
        typeof window !== 'undefined' &&
        window.location?.origin?.startsWith('http') &&
        !window.location.origin.includes('localhost')
          ? release.apkDownloadUrl
          : release.apkFallbackApiPath || release.apkDownloadUrl;

      const link = document.createElement('a');
      link.href = targetUrl;
      link.download = release.apkFileName;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      setDownloadError(t('distribution.downloadFailed'));
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopySha = async (): Promise<void> => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(release.apkSha256);
        setCopiedSha(true);
        window.setTimeout(() => setCopiedSha(false), 2000);
      } catch {
        // ignore
      }
    }
  };

  const handleShare = async (): Promise<void> => {
    const res = await shareSurakshakApp(release);
    if (res.status === 'copied') {
      setShareFeedback(t('distribution.linkCopied'));
    } else if (res.status === 'shared') {
      setShareFeedback(t('distribution.sharedSuccess'));
    }
  };

  const handleCopyLink = async (): Promise<void> => {
    const ok = await copyOfficialLink(release);
    if (ok) {
      setShareFeedback(t('distribution.linkCopied'));
    }
  };

  return (
    <div data-testid="download-screen" className="mx-auto max-w-2xl space-y-5 pb-10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone/15 bg-white text-ink dark:border-dark-border dark:bg-charcoal dark:text-off-white cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <img
            src="/surakshak-logo.png"
            alt="Surakshak"
            className="h-10 w-10 rounded-xl object-contain"
          />
          <div>
            <h1 className="text-xl font-bold text-ink dark:text-off-white">
              {t('distribution.downloadTitle')}
            </h1>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              {t('distribution.downloadSubtitle')}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-shakti-purple/15 px-3 py-1 text-xs font-bold text-shakti-purple dark:text-purple-300">
          v{release.versionName}
        </span>
      </div>

      {/* Release Metadata Summary */}
      <div className="grid grid-cols-2 gap-3 rounded-3xl border border-stone/15 bg-white p-4 sm:grid-cols-4 dark:border-dark-border dark:bg-charcoal">
        <div>
          <p className="text-[11px] text-stone dark:text-dark-text-secondary">
            {t('distribution.latestVersion')}
          </p>
          <p className="text-sm font-bold text-ink dark:text-off-white">
            v{release.versionName} ({release.versionCode})
          </p>
        </div>
        <div>
          <p className="text-[11px] text-stone dark:text-dark-text-secondary">
            {t('distribution.releaseDate')}
          </p>
          <p className="text-sm font-bold text-ink dark:text-off-white">{release.releaseDate}</p>
        </div>
        <div>
          <p className="text-[11px] text-stone dark:text-dark-text-secondary">
            {t('distribution.apkSize')}
          </p>
          <p className="text-sm font-bold text-ink dark:text-off-white">
            {formatApkSize(release.apkSizeBytes)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-stone dark:text-dark-text-secondary">
            {t('distribution.supportedAndroid')}
          </p>
          <p className="text-sm font-bold text-ink dark:text-off-white">
            {release.minAndroidVersion}+
          </p>
        </div>
      </div>

      {/* Android Universal APK Card */}
      <div
        data-testid="android-download-card"
        className="rounded-3xl border border-shakti-purple/30 bg-white p-5 shadow-sm dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-shakti-purple/15 text-shakti-purple">
              <Smartphone className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink dark:text-off-white">
                {t('distribution.androidDownload')}
              </h2>
              <p className="text-xs text-stone dark:text-dark-text-secondary">
                {release.supportedArchitectures.join(' • ')}
              </p>
            </div>
          </div>
          {platform === 'ios' && (
            <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              {t('distribution.androidOnlyBadge')}
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="download-apk-btn"
          disabled={isDownloading}
          onClick={() => void handleAndroidDownload()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-shakti-purple py-3.5 text-sm font-bold text-white shadow transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          {t('distribution.downloadApk')} ({formatApkSize(release.apkSizeBytes)})
        </button>

        {downloadError && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-error-red/10 px-3 py-2 text-xs text-error-red">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {downloadError}
            </span>
            <button
              type="button"
              onClick={() => void handleAndroidDownload()}
              className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t('distribution.retry')}
            </button>
          </div>
        )}

        {/* SHA-256 Checksum */}
        <div className="mt-4 rounded-2xl bg-off-white p-3 dark:bg-near-black">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink dark:text-off-white">
              <ShieldCheck className="h-4 w-4 text-forest-green" />
              SHA-256
            </span>
            <button
              type="button"
              onClick={() => void handleCopySha()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-shakti-purple cursor-pointer"
            >
              {copiedSha ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSha ? t('distribution.linkCopied') : t('distribution.copyLink')}
            </button>
          </div>
          <p className="mt-1 break-all font-mono text-[10px] text-stone dark:text-dark-text-secondary">
            {release.apkSha256}
          </p>
        </div>
      </div>

      {/* iOS & Website / PWA Card */}
      <div
        data-testid="ios-web-download-card"
        className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-shakti-purple/10 text-shakti-purple">
            <Globe className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink dark:text-off-white">
              {t('distribution.iosDownload')} &amp; {t('distribution.websiteVersion')}
            </h2>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              {release.iosAppStoreUrl
                ? t('distribution.iosAppStoreReady')
                : t('distribution.iosPwaNotice')}
            </p>
          </div>
        </div>
        {release.iosAppStoreUrl && (
          <a
            href={release.iosAppStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2 text-xs font-bold text-white dark:bg-off-white dark:text-ink"
          >
            {t('distribution.iosDownload')}
          </a>
        )}
      </div>

      {/* Installation Instructions & FAQ */}
      <div className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <h2 className="text-sm font-bold text-ink dark:text-off-white">
          {t('distribution.installInstructions')}
        </h2>
        <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-xs text-stone dark:text-dark-text-secondary">
          <li>{t('distribution.installStep1')}</li>
          <li>{t('distribution.installStep2')}</li>
          <li>{t('distribution.installStep3')}</li>
          <li>{t('distribution.installStep4')}</li>
          <li>{t('distribution.installStep5')}</li>
        </ol>
        <p className="mt-3 text-[11px] text-stone dark:text-dark-text-secondary">
          {t('distribution.upgradePreservesData')}
        </p>
      </div>

      {/* Share Section */}
      <div className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <h2 className="text-sm font-bold text-ink dark:text-off-white">
          {t('distribution.shareApp')}
        </h2>
        <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
          {t('distribution.shareDescription')}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-shakti-purple px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            {t('distribution.shareApp')}
          </button>
          <a
            href={buildWhatsAppShareUrl(release)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone/20 px-3.5 py-2 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white"
          >
            WhatsApp
          </a>
          <a
            href={buildTelegramShareUrl(release)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone/20 px-3.5 py-2 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white"
          >
            Telegram
          </a>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone/20 px-3.5 py-2 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            {t('distribution.copyLink')}
          </button>
        </div>
        {shareFeedback && (
          <p className="mt-2 text-xs font-semibold text-forest-green">{shareFeedback}</p>
        )}
      </div>
    </div>
  );
}
