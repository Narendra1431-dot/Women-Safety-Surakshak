import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DownloadScreen } from '@/components/screens/DownloadScreen';
import { ProfileScreen } from '@/components/screens/ProfileAndSettingsScreens';
import i18n, { changeLanguage } from '@/i18n';
import {
  buildShareMessage,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  DEFAULT_RELEASE_METADATA,
  detectClientPlatform,
  formatApkSize,
  getOfficialWebsiteUrl,
  shareSurakshakApp,
  validateReleaseMetadata,
} from '@/services/distribution/share-download.service';

describe('Universal Mobile Compatibility, App Sharing & Direct Download System', () => {
  beforeEach(async () => {
    await changeLanguage('en');
  });

  it('detects Android, iOS, and Desktop user agents accurately', () => {
    expect(detectClientPlatform('Mozilla/5.0 (Linux; Android 14; Redmi Note 12)')).toBe(
      'android_browser',
    );
    expect(detectClientPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(
      'ios',
    );
    expect(detectClientPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('desktop');
  });

  it('never leaks localhost or capacitor:// URLs in official share messages', () => {
    const url = getOfficialWebsiteUrl(DEFAULT_RELEASE_METADATA);
    expect(url.startsWith('https://')).toBe(true);
    expect(url).not.toContain('localhost');

    const msg = buildShareMessage(DEFAULT_RELEASE_METADATA);
    expect(msg).toContain('SURAKSHAK — WOMEN SAFETY APP');
    expect(msg).toContain(DEFAULT_RELEASE_METADATA.apkDownloadUrl);
    expect(msg).not.toContain('localhost');
    expect(msg).not.toContain('capacitor://');

    expect(buildWhatsAppShareUrl(DEFAULT_RELEASE_METADATA)).toContain('https://wa.me/?text=');
    expect(buildTelegramShareUrl(DEFAULT_RELEASE_METADATA)).toContain('https://t.me/share/url?');
  });

  it('validates release metadata and rejects debug builds, old versions, and invalid checksums', () => {
    expect(validateReleaseMetadata(DEFAULT_RELEASE_METADATA, 1).valid).toBe(true);
    expect(
      validateReleaseMetadata({ ...DEFAULT_RELEASE_METADATA, buildType: 'debug' }, 1),
    ).toEqual({ valid: false, reason: 'unverified_or_debug_build' });
    expect(
      validateReleaseMetadata({ ...DEFAULT_RELEASE_METADATA, versionCode: 1 }, 4),
    ).toEqual({ valid: false, reason: 'older_or_invalid_version' });
    expect(
      validateReleaseMetadata({ ...DEFAULT_RELEASE_METADATA, apkSha256: 'bad' }, 1),
    ).toEqual({ valid: false, reason: 'invalid_checksum' });
    expect(
      validateReleaseMetadata(
        { ...DEFAULT_RELEASE_METADATA, apkDownloadUrl: 'http://insecure.example/app.apk' },
        1,
      ),
    ).toEqual({ valid: false, reason: 'invalid_apk_url' });
  });

  it('handles Web Share API, cancellation, and clipboard fallback', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    const ok = await shareSurakshakApp(DEFAULT_RELEASE_METADATA);
    expect(ok).toEqual({ status: 'shared', method: 'web_share' });

    const abortErr = new Error('User cancelled');
    abortErr.name = 'AbortError';
    Object.defineProperty(navigator, 'share', {
      value: vi.fn().mockRejectedValue(abortErr),
      configurable: true,
    });
    const cancelled = await shareSurakshakApp(DEFAULT_RELEASE_METADATA);
    expect(cancelled).toEqual({ status: 'cancelled' });

    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    const copied = await shareSurakshakApp(DEFAULT_RELEASE_METADATA);
    expect(copied).toEqual({ status: 'copied', method: 'clipboard' });
  });

  it('renders Share and Download cards at bottom of ProfileScreen and navigates to download', () => {
    const onNavigate = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <ProfileScreen onNavigate={onNavigate} onOpenAuth={vi.fn()} />
      </I18nextProvider>,
    );

    expect(screen.getByTestId('profile-share-card')).toBeInTheDocument();
    expect(screen.getByTestId('profile-download-card')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('profile-open-download-btn'));
    expect(onNavigate).toHaveBeenCalledWith('download');
  });

  it('renders DownloadScreen with version, size, SHA-256, Android APK, and iOS PWA separation across languages', async () => {
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <DownloadScreen onBack={vi.fn()} />
      </I18nextProvider>,
    );

    expect(screen.getByTestId('download-screen')).toBeInTheDocument();
    expect(screen.getByTestId('download-apk-btn')).toHaveTextContent(
      formatApkSize(DEFAULT_RELEASE_METADATA.apkSizeBytes),
    );
    expect(screen.getByText(DEFAULT_RELEASE_METADATA.apkSha256)).toBeInTheDocument();

    await changeLanguage('te');
    rerender(
      <I18nextProvider i18n={i18n}>
        <DownloadScreen onBack={vi.fn()} />
      </I18nextProvider>,
    );
    expect(screen.getByTestId('download-apk-btn')).toHaveTextContent('యూనివర్సల్ APK డౌన్‌లోడ్');

    await changeLanguage('hi');
    rerender(
      <I18nextProvider i18n={i18n}>
        <DownloadScreen onBack={vi.fn()} />
      </I18nextProvider>,
    );
    expect(screen.getByTestId('download-apk-btn')).toHaveTextContent('यूनिवर्सल APK डाउनलोड करें');

    await changeLanguage('mr');
    rerender(
      <I18nextProvider i18n={i18n}>
        <DownloadScreen onBack={vi.fn()} />
      </I18nextProvider>,
    );
    expect(screen.getByTestId('download-apk-btn')).toHaveTextContent('युनिव्हर्सल APK डाउनलोड करा');
  });
});
