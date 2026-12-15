import {
  ArrowLeft,
  Bell,
  Calculator,
  ChevronRight,
  Copy,
  Download,
  Globe,
  History,
  Lock,
  LogOut,
  Mic,
  Settings,
  Share2,
  Shield,
  Users,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG, SOS_PREVIEW_LATITUDE, SOS_PREVIEW_LONGITUDE } from '@/constants/config';
import { LANGUAGE_OPTIONS, languageLabel } from '@/constants/languages';
import type { AppRoute } from '@/constants/routes';
import { STORAGE_KEYS } from '@/constants/storage';
import { changeLanguage } from '@/i18n';
import {
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  copyOfficialLink,
  DEFAULT_RELEASE_METADATA,
  detectClientPlatform,
  formatApkSize,
  shareSurakshakApp,
} from '@/services/distribution/share-download.service';
import { useAuthStore } from '@/stores/auth.store';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useUserStore } from '@/stores/user.store';
import type { Language } from '@/types/user.types';
import { getLocationUrl } from '@/utils/location.utils';
import { maskPhone, validateIndianPhone } from '@/utils/phone.utils';
import { hashPin } from '@/utils/pin.utils';
import { buildSOSMessage, calculateSMSCharacterCount } from '@/utils/sms.utils';

interface ProfileScreenProps {
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
}

export function ProfileScreen({ onNavigate, onOpenAuth }: ProfileScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const profile = useAuthStore((s) => s.womenSafetyUser);
  const isGuest = useAuthStore((s) => s.isGuest);
  const signOut = useAuthStore((s) => s.signOut);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const contacts = useUserStore((s) => s.emergencyContacts).filter((c) => !c.isPredefined);
  const smsHistory = useSafetyStore((s) => s.smsHistory);
  const recordings = useSafetyStore((s) => s.recordings);

  // ---- Bug 8: inline profile editing state ----
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editState, setEditState] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [profileFeedback, setProfileFeedback] = useState<
    { kind: 'success' | 'error'; message: string } | null
  >();
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const clientPlatform = detectClientPlatform();
  const releaseMeta = DEFAULT_RELEASE_METADATA;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const storedPhotoUrl = (() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.PROFILE_PHOTO_DATA_URL);
    } catch {
      return null;
    }
  })();
  const displayPhoto = photoDataUrl ?? storedPhotoUrl ?? profile?.profilePhotoUrl ?? '';

  const startEditing = (): void => {
    if (!profile) return;
    setEditName(profile.name ?? '');
    // Show the editable national form (strip +91) so validation matches user expectation.
    const national = profile.phone?.replace(/^\+91/, '') ?? '';
    setEditPhone(national);
    setEditCity(profile.city ?? '');
    setEditState(profile.state ?? '');
    setPhotoDataUrl(null);
    setProfileFeedback(null);
    setIsEditing(true);
  };

  const cancelEditing = (): void => {
    setIsEditing(false);
    setProfileFeedback(null);
  };

  const handlePhotoSelected = (file: File | null): void => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileFeedback({ kind: 'error', message: 'Please choose an image file.' });
      return;
    }
    if (file.size > 1_500_000) {
      setProfileFeedback({ kind: 'error', message: 'Image too large — please pick one under 1.5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoDataUrl(typeof reader.result === 'string' ? reader.result : null);
      setProfileFeedback(null);
    };
    reader.onerror = () => {
      setProfileFeedback({ kind: 'error', message: 'Could not read that image.' });
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = (e: React.FormEvent): void => {
    e.preventDefault();
    const result = updateProfile({
      name: editName,
      phone: editPhone,
      city: editCity,
      state: editState,
      ...(photoDataUrl !== null ? { profilePhotoDataUrl: photoDataUrl } : {}),
    });
    if (!result.ok) {
      const messages: Record<string, string> = {
        invalid_name: 'Name must be 2-60 characters.',
        invalid_phone: 'Please enter a valid 10-digit Indian mobile number.',
        invalid_city: 'City must be 2-60 characters.',
        invalid_state: 'State must be 2-60 characters.',
        guest_cannot_edit: 'Guest sessions cannot edit a profile.',
      };
      setProfileFeedback({
        kind: 'error',
        message: messages[result.error ?? ''] ?? 'Could not save profile.',
      });
      return;
    }
    setProfileFeedback({ kind: 'success', message: 'Profile saved.' });
    setIsEditing(false);
  };

  const currentLang = (i18n.language as Language) || 'en';

  return (
    <div className="space-y-5 pb-6">
      <div className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {displayPhoto ? (
              <img
                src={displayPhoto}
                alt="Profile"
                className="h-14 w-14 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-shakti-purple text-xl font-extrabold text-white">
                {(profile?.name ?? 'G').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="text-lg font-extrabold text-ink dark:text-off-white">
                {isGuest ? 'Guest User' : profile?.name ?? 'Women Safety User'}
              </h1>
              <p className="text-xs text-stone dark:text-dark-text-secondary">
                {isGuest
                  ? 'Limited local session'
                  : `${maskPhone(profile?.phone ?? '')} • ${profile?.city ?? ''}${profile?.state ? `, ${profile.state}` : ''}`.trim()}
              </p>
            </div>
          </div>
          {isGuest ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-xl bg-shakti-purple px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              {t('common.signIn')}
            </button>
          ) : (
            <div className="flex flex-col gap-1.5">
              {!isEditing && (
                <button
                  type="button"
                  onClick={startEditing}
                  className="rounded-xl bg-shakti-purple px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {t('common.editProfile')}
                </button>
              )}
              <button
                type="button"
                onClick={signOut}
                className="flex items-center gap-1 rounded-xl border border-stone/20 px-3 py-2 text-xs font-semibold text-stone hover:text-error-red dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t('common.signOut')}
              </button>
            </div>
          )}
        </div>

        {/* Bug 8: profile edit form */}
        {isEditing && profile && (
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-2.5 border-t border-stone/10 pt-4 dark:border-dark-border">
            <div className="flex items-center gap-3">
              {photoDataUrl ?? storedPhotoUrl ? (
                <img
                  src={photoDataUrl ?? storedPhotoUrl ?? ''}
                  alt="Preview"
                  className="h-12 w-12 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-shakti-purple/10 text-lg font-extrabold text-shakti-purple">
                  {(editName || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg border border-stone/20 px-3 py-1.5 text-xs font-semibold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
                >
                  {t('common.choosePhoto')}
                </button>
                {(photoDataUrl ?? storedPhotoUrl) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="rounded-lg border border-error-red/30 px-3 py-1.5 text-xs font-semibold text-error-red cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePhotoSelected(e.target.files?.[0] ?? null)}
              />
            </div>
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Full Name"
              aria-label="Full Name"
              maxLength={60}
              className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
            />
            <input
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              placeholder="10-digit mobile number"
              aria-label="Phone"
              inputMode="numeric"
              className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
            />
            <div className="flex gap-2">
              <input
                value={editCity}
                onChange={(e) => setEditCity(e.target.value)}
                placeholder="City"
                aria-label="City"
                maxLength={60}
                className="w-1/2 rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
              />
              <input
                value={editState}
                onChange={(e) => setEditState(e.target.value)}
                placeholder="State"
                aria-label="State"
                maxLength={60}
                className="w-1/2 rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
              />
            </div>
            {profileFeedback && (
              <p
                className={`rounded-xl px-3 py-2 text-xs font-medium ${
                  profileFeedback.kind === 'success'
                    ? 'bg-forest-green/10 text-forest-green'
                    : 'bg-error-red/10 text-error-red'
                }`}
              >
                {profileFeedback.message}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-xl bg-shakti-purple px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={cancelEditing}
                className="rounded-xl border border-stone/20 px-4 py-2 text-xs font-semibold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Language Switcher */}
      <div className="rounded-3xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          <Globe className="h-4 w-4 text-shakti-purple" />
          Language ({languageLabel(currentLang)})
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LANGUAGE_OPTIONS.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => {
                void changeLanguage(lang.code);
                if (!isGuest) {
                  updateProfile({ language: lang.code });
                }
              }}
              className={`rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer ${
                currentLang === lang.code
                  ? 'border-shakti-purple bg-shakti-purple text-white'
                  : 'border-stone/20 text-ink dark:border-dark-border dark:text-off-white'
              }`}
            >
              {lang.flag} {lang.native}
            </button>
          ))}
        </div>
      </div>

      {/* Menu List */}
      <div className="divide-y divide-stone/10 overflow-hidden rounded-3xl border border-stone/15 bg-white dark:divide-dark-border dark:border-dark-border dark:bg-charcoal">
        {[
          {
            label: t('home.emergencyContacts'),
            sub: `${contacts.length} personal contacts`,
            icon: Users,
            route: 'emergency-contacts' as const,
          },
          {
            label: 'Alert History',
            sub: `${smsHistory.length} SMS alerts logged`,
            icon: History,
            route: 'sms-alert-history' as const,
          },
          {
            label: 'Evidence Recordings',
            sub: `${recordings.length} audio clips`,
            icon: Mic,
            route: 'silent-recording' as const,
          },
          {
            label: 'Safety & Disguise Settings',
            sub: 'SOS, Voice, Recording, Journey, Privacy',
            icon: Settings,
            route: 'settings' as const,
          },
          {
            label: 'System Diagnostics',
            sub: 'GPS, Mic, TTS, Bluetooth, Network & Storage',
            icon: Shield,
            route: 'diagnostics' as const,
          },
          {
            label: 'Cloud Sync & Privacy',
            sub: 'Firebase Auth, Offline Queue & Consent',
            icon: Bell,
            route: 'cloud-sync' as const,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              className="flex w-full items-center justify-between p-4 text-left transition hover:bg-off-white dark:hover:bg-near-black cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-shakti-purple/10 text-shakti-purple">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-ink dark:text-off-white">{item.label}</p>
                  <p className="text-xs text-stone dark:text-dark-text-secondary">{item.sub}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-stone" />
            </button>
          );
        })}
      </div>

      {/* Export Complete Android/Expo Project ZIP */}
      <div className="rounded-3xl border border-shakti-purple/30 bg-shakti-purple/5 p-5 dark:border-dark-border dark:bg-charcoal">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-ink dark:text-off-white">
              Android / Expo Project Package (WomenSafety.zip)
            </h2>
            <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
              Complete 375-file Women Safety mobile app source package including Expo Router
              screens, Kotlin BLE &amp; Wi-Fi Aware mesh native module, Firebase services, assets,
              tests, and config files. Extract into C:\WomenSafety\.
            </p>
          </div>
        </div>
        <a
          href="/WomenSafety.zip"
          download="WomenSafety.zip"
          className="mt-3 inline-flex items-center gap-2 rounded-xl bg-shakti-purple px-4 py-2.5 text-xs font-bold text-white shadow transition hover:opacity-95"
        >
          <Download className="h-4 w-4" />
          Download WomenSafety.zip (2.57 MB)
        </a>
      </div>

      {/* Option A — Share Surakshak */}
      <div
        data-testid="profile-share-card"
        className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-shakti-purple/10 text-shakti-purple">
            <Share2 className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-ink dark:text-off-white">
              {t('distribution.shareApp')}
            </h2>
            <p className="mt-0.5 text-xs text-stone dark:text-dark-text-secondary">
              {t('distribution.shareDescription')}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="profile-share-btn"
            onClick={() => {
              void shareSurakshakApp(releaseMeta).then((res) => {
                if (res.status === 'copied') setShareFeedback(t('distribution.linkCopied'));
                else if (res.status === 'shared') setShareFeedback(t('distribution.sharedSuccess'));
                else if (res.status === 'unavailable')
                  setShareFeedback(t('distribution.shareUnavailable'));
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-shakti-purple px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            {t('distribution.shareApp')}
          </button>
          <a
            href={buildWhatsAppShareUrl(releaseMeta)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone/20 px-3 py-2 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white"
          >
            WhatsApp
          </a>
          <a
            href={buildTelegramShareUrl(releaseMeta)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone/20 px-3 py-2 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white"
          >
            Telegram
          </a>
          <button
            type="button"
            onClick={() => {
              void copyOfficialLink(releaseMeta).then((ok) => {
                if (ok) setShareFeedback(t('distribution.linkCopied'));
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone/20 px-3 py-2 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            {t('distribution.copyLink')}
          </button>
        </div>
        {shareFeedback && (
          <p className="mt-2 text-xs font-semibold text-forest-green">{shareFeedback}</p>
        )}
      </div>

      {/* Option B — Download Surakshak */}
      <div
        data-testid="profile-download-card"
        className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-shakti-purple/10 text-shakti-purple">
              <Download className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-ink dark:text-off-white">
                {t('distribution.downloadApp')}
              </h2>
              <p className="mt-0.5 text-xs text-stone dark:text-dark-text-secondary">
                {clientPlatform === 'ios'
                  ? t('distribution.iosPwaNotice')
                  : t('distribution.downloadSubtitle')}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-shakti-purple/10 px-2.5 py-0.5 text-[10px] font-bold text-shakti-purple">
            v{releaseMeta.versionName}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-stone dark:text-dark-text-secondary">
          <span>
            {t('distribution.releaseDate')}: <strong className="text-ink dark:text-off-white">{releaseMeta.releaseDate}</strong>
          </span>
          <span>
            {t('distribution.apkSize')}: <strong className="text-ink dark:text-off-white">{formatApkSize(releaseMeta.apkSizeBytes)}</strong>
          </span>
          <span className="col-span-2">
            {t('distribution.supportedAndroid')}: <strong className="text-ink dark:text-off-white">{releaseMeta.minAndroidVersion}+</strong>
          </span>
          <span className="col-span-2 break-all font-mono text-[10px]">
            SHA-256: {releaseMeta.apkSha256}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="profile-open-download-btn"
            onClick={() => onNavigate('download')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-shakti-purple px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {clientPlatform === 'ios'
              ? releaseMeta.iosAppStoreUrl
                ? t('distribution.iosDownload')
                : t('distribution.websiteVersion')
              : t('distribution.downloadApk')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsScreen({
  onBack,
  onOpenDisguise,
}: {
  onBack: () => void;
  onOpenDisguise: () => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const profile = useAuthStore((s) => s.womenSafetyUser);
  const shakeEnabled = useSafetyStore((s) => s.shakeEnabled);
  const lowBatteryEnabled = useSafetyStore((s) => s.lowBatteryEnabled);
  const followDetectionEnabled = useSafetyStore((s) => s.followDetectionEnabled);
  const notifyArrivalSms = useSafetyStore((s) => s.notifyArrivalSms);
  const customSosTemplate = useSafetyStore((s) => s.customSosTemplate);
  const setPreference = useSafetyStore((s) => s.setPreference);
  const setCustomSosTemplate = useSafetyStore((s) => s.setCustomSosTemplate);

  const disguiseEnabled = useDisguiseStore((s) => s.isEnabled);
  const setDisguiseEnabled = useDisguiseStore((s) => s.setEnabled);

  const [pin, setPin] = useState('');
  const [pinSaved, setPinSaved] = useState(false);

  const previewMsg = buildSOSMessage(
    profile?.name ?? 'Ananya',
    getLocationUrl(SOS_PREVIEW_LATITUDE, SOS_PREVIEW_LONGITUDE),
    (i18n.language as Language) || 'en',
    customSosTemplate || null,
    0.42,
  );
  const smsStats = calculateSMSCharacterCount(previewMsg);

  const handleSavePin = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!new RegExp(`^\\d{${APP_CONFIG.DISGUISE_PIN_LENGTH}}$`).test(pin)) return;
    const hashed = await hashPin(pin);
    try {
      localStorage.setItem(STORAGE_KEYS.DISGUISE_PIN_HASH, hashed);
      localStorage.setItem(STORAGE_KEYS.DISGUISE_ENABLED, 'true');
    } catch {
      // ignore
    }
    setDisguiseEnabled(true);
    setPin('');
    setPinSaved(true);
    window.setTimeout(() => setPinSaved(false), 2500);
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">{t('common.settings')}</h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Triggers, Disguise PIN, and SOS SMS Template
          </p>
        </div>
      </div>

      {/* Safety Toggles */}
      <div className="divide-y divide-stone/10 rounded-3xl border border-stone/15 bg-white dark:divide-dark-border dark:border-dark-border dark:bg-charcoal">
        {[
          {
            key: 'shakeEnabled' as const,
            label: 'Shake Phone to Trigger SOS',
            desc: 'Detects vigorous shake gestures for hands-free SOS',
            val: shakeEnabled,
          },
          {
            key: 'lowBatteryEnabled' as const,
            label: 'Low-Battery Auto Alert (<20%)',
            desc: 'Shares last location when battery drops critically low',
            val: lowBatteryEnabled,
          },
          {
            key: 'followDetectionEnabled' as const,
            label: 'Suspicious Follow Detection',
            desc: 'Warns if stationary/moving pattern indicates trailing',
            val: followDetectionEnabled,
          },
          {
            key: 'notifyArrivalSms' as const,
            label: 'Safe Journey Arrival SMS',
            desc: 'Notify contacts automatically upon safe arrival',
            val: notifyArrivalSms,
          },
        ].map((item) => (
          <label
            key={item.key}
            className="flex items-center justify-between gap-4 p-4 cursor-pointer"
          >
            <div>
              <p className="text-sm font-bold text-ink dark:text-off-white">{item.label}</p>
              <p className="text-xs text-stone dark:text-dark-text-secondary">{item.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={item.val}
              onChange={(e) => setPreference(item.key, e.target.checked)}
              className="h-5 w-5 accent-shakti-purple"
            />
          </label>
        ))}
      </div>

      {/* Disguise Mode PIN */}
      <div className="space-y-3 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-shakti-purple" />
            <h2 className="text-sm font-bold text-ink dark:text-off-white">
              {t('ui.calculatorDisguiseMode')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenDisguise}
            className="rounded-lg bg-shakti-purple/10 px-3 py-1 text-xs font-bold text-shakti-purple cursor-pointer"
          >
            {t('common.launchNow')}
          </button>
        </div>
        <p className="text-xs text-stone dark:text-dark-text-secondary">
          Status: {disguiseEnabled ? 'Armed (PIN configured)' : 'Default PIN 1234'}
        </p>
        <form onSubmit={(e) => void handleSavePin(e)} className="flex gap-2">
          <input
            type="password"
            maxLength={APP_CONFIG.DISGUISE_PIN_LENGTH}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="Set 4-digit PIN"
            className="flex-1 rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-shakti-purple px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            {t('common.savePin')}
          </button>
        </form>
        {pinSaved && (
          <p className="text-xs font-semibold text-forest-green">
            Disguise PIN hashed (SHA-256) and saved!
          </p>
        )}
      </div>

      {/* Custom SOS Template */}
      <div className="space-y-3 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-primary-red" />
          <h2 className="text-sm font-bold text-ink dark:text-off-white">
            {t('ui.customSosTemplate')}
          </h2>
        </div>
        <textarea
          rows={3}
          value={customSosTemplate}
          onChange={(e) => setCustomSosTemplate(e.target.value)}
          placeholder="Optional custom template using {name}, {location}, {battery}"
          className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />
        <div className="rounded-2xl bg-off-white p-3 dark:bg-near-black">
          <p className="text-[11px] font-bold uppercase text-stone dark:text-dark-text-secondary">
            Live Preview ({smsStats.charCount} chars • {smsStats.segments} segment(s) •{' '}
            {smsStats.isUnicode ? 'UCS-2' : 'GSM-7'})
          </p>
          <p className="mt-1 whitespace-pre-line font-mono text-[11px] text-ink dark:text-off-white">
            {previewMsg}
          </p>
        </div>
      </div>
    </div>
  );
}

export function AuthModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation();
  const signInDemoUser = useAuthStore((s) => s.signInDemoUser);
  const signInAsGuest = useAuthStore((s) => s.signInAsGuest);

  const [name, setName] = useState('Ananya Sharma');
  const [phone, setPhone] = useState('9876543210');
  const [city, setCity] = useState('Mumbai');
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!validateIndianPhone(phone)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    signInDemoUser(name.trim() || 'Ananya Sharma', `+91${phone.replace(/\D/g, '').slice(-10)}`, city.trim() || 'Mumbai');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-red text-white">
            <Shield className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-extrabold text-ink dark:text-off-white">
              {t('auth.welcome')}
            </h2>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              {t('auth.tagline')}
            </p>
          </div>
        </div>

        <form onSubmit={handleSignIn} className="mt-5 space-y-3">
          {error && (
            <p className="rounded-xl bg-error-red/10 px-3 py-2 text-xs font-medium text-error-red">
              {error}
            </p>
          )}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t('auth.phonePlaceholder')}
            className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City (e.g. Mumbai)"
            className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-shakti-purple py-3 text-sm font-bold text-white cursor-pointer"
          >
            <Lock className="h-4 w-4" />
            {t('auth.continueWithPhone')}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            signInAsGuest();
            onClose();
          }}
          className="mt-3 w-full rounded-xl border border-stone/20 py-2.5 text-xs font-semibold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
        >
          {t('auth.continueAsGuest')}
        </button>
      </div>
    </div>
  );
}
