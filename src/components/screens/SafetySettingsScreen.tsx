import {
  Activity,
  ArrowLeft,
  BatteryCharging,
  Bell,
  Calculator,
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  Lock,
  MapPin,
  Mic,
  Navigation,
  PhoneCall,
  RotateCcw,
  Shield,
  ShieldAlert,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG, SOS_PREVIEW_LATITUDE, SOS_PREVIEW_LONGITUDE } from '@/constants/config';
import { LANGUAGE_OPTIONS } from '@/constants/languages';
import type { AppRoute } from '@/constants/routes';
import { STORAGE_KEYS } from '@/constants/storage';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { voiceNotificationService } from '@/services/notifications/voice-notification.service';
import { useAuthStore } from '@/stores/auth.store';
import { useBatteryStore } from '@/stores/battery.store';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';
import { useUserStore } from '@/stores/user.store';
import { useVoiceNotificationStore, type VoiceCategory } from '@/stores/voice-notification.store';
import type { Language } from '@/types/user.types';
import { getLocationUrl } from '@/utils/location.utils';
import { maskPhone, placeCall, validateEmergencyDialTarget } from '@/utils/phone.utils';
import { hashPin } from '@/utils/pin.utils';
import { buildSOSMessage, calculateSMSCharacterCount } from '@/utils/sms.utils';

interface SafetySettingsScreenProps {
  onBack: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenDisguise: () => void;
}

type SectionId =
  | 'contacts'
  | 'sos'
  | 'journey'
  | 'location'
  | 'voice'
  | 'recording'
  | 'fakecall'
  | 'nearby'
  | 'privacy';

export function SafetySettingsScreen({
  onBack,
  onNavigate,
  onOpenDisguise,
}: SafetySettingsScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const batteryLevel = useBatteryStore((s) => s.levelPercent);
  const batteryCharging = useBatteryStore((s) => s.isCharging);
  const batteryProfile = useBatteryStore((s) => s.profile);
  const profile = useAuthStore((s) => s.womenSafetyUser);
  const contacts = useUserStore((s) => s.emergencyContacts).filter((c) => !c.isPredefined);
  const setPrimaryContact = useUserStore((s) => s.setPrimaryContact);
  const gpsStatus = useLocationStore((s) => s.gpsStatus);

  // Core safety store
  const shakeEnabled = useSafetyStore((s) => s.shakeEnabled);
  const lowBatteryEnabled = useSafetyStore((s) => s.lowBatteryEnabled);
  const followDetectionEnabled = useSafetyStore((s) => s.followDetectionEnabled);
  const notifyArrivalSms = useSafetyStore((s) => s.notifyArrivalSms);
  const customSosTemplate = useSafetyStore((s) => s.customSosTemplate);
  const recordings = useSafetyStore((s) => s.recordings);
  const setPreference = useSafetyStore((s) => s.setPreference);
  const setCustomSosTemplate = useSafetyStore((s) => s.setCustomSosTemplate);

  // Extended centralized safety settings
  const settings = useSafetySettingsStore();

  // Voice notification store (Bug 6)
  const voice = useVoiceNotificationStore();

  // Disguise store
  const disguiseEnabled = useDisguiseStore((s) => s.isEnabled);
  const setDisguiseEnabled = useDisguiseStore((s) => s.setEnabled);

  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    contacts: true,
    sos: true,
    journey: false,
    location: false,
    voice: false,
    recording: false,
    fakecall: false,
    nearby: false,
    privacy: true,
  });

  const [emergencyInput, setEmergencyInput] = useState(settings.configuredEmergencyNumber);
  const [emergencyFeedback, setEmergencyFeedback] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [pinSaved, setPinSaved] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteData, setConfirmDeleteData] = useState(false);
  const [exportPreview, setExportPreview] = useState<string | null>(null);
  const [nativePerms, setNativePerms] = useState<{
    fineLocation: boolean;
    coarseLocation?: boolean;
    backgroundLocation: boolean;
    notifications: boolean;
    microphone?: boolean;
    gpsEnabled?: boolean;
  } | null>(null);

  useEffect(() => {
    if (isAndroidNativeApp()) {
      void SurakshakNative.getPermissionStatus().then(setNativePerms).catch(() => {});
    }
  }, []);

  const toggleSection = (id: SectionId): void => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const numberValidation = validateEmergencyDialTarget(emergencyInput);

  const handleSaveEmergencyNumber = (): void => {
    const res = settings.setConfiguredEmergencyNumber(emergencyInput, false);
    if (!res.valid) {
      setEmergencyFeedback(res.reason ?? 'Invalid emergency number.');
      return;
    }
    setEmergencyFeedback(
      res.warning
        ? `${res.warning} Tap "Verify & Approve" below before testing ACTION_DIAL.`
        : 'Emergency number saved.',
    );
  };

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

  const previewMsg = buildSOSMessage(
    profile?.name ?? 'Ananya',
    getLocationUrl(SOS_PREVIEW_LATITUDE, SOS_PREVIEW_LONGITUDE),
    (i18n.language as Language) || 'en',
    customSosTemplate || null,
    0.42,
  );
  const smsStats = calculateSMSCharacterCount(previewMsg);

  const SectionHeader = ({
    id,
    icon: Icon,
    title,
    subtitle,
  }: {
    id: SectionId;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    subtitle: string;
  }) => (
    <button
      type="button"
      onClick={() => toggleSection(id)}
      className="flex w-full items-center justify-between gap-3 p-4 text-left cursor-pointer"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-shakti-purple/10 text-shakti-purple">
          <Icon className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-bold text-ink dark:text-off-white">{title}</p>
          <p className="text-xs text-stone dark:text-dark-text-secondary">{subtitle}</p>
        </div>
      </div>
      {openSections[id] ? (
        <ChevronUp className="h-4 w-4 text-stone" />
      ) : (
        <ChevronDown className="h-4 w-4 text-stone" />
      )}
    </button>
  );

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-ink dark:text-off-white">{t('ui.safetySettings')}</h1>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              Centralized control for SOS, Voice, Recording, Journey &amp; Privacy
            </p>
          </div>
        </div>
      </div>

      <div
        data-testid="adaptive-battery-card"
        className="flex items-center justify-between gap-3 rounded-2xl border border-shakti-purple/20 bg-white px-4 py-3 dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-shakti-purple/10 text-shakti-purple">
            <BatteryCharging className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-ink dark:text-off-white">
              {t('ui.batteryTitle', 'Adaptive Battery Profile')}
              {batteryLevel !== null ? ` • ${batteryLevel}%` : ''}
              {batteryCharging ? ` (${t('ui.batteryCharging', 'Charging')})` : ''}
            </p>
            <p className="text-[11px] text-stone dark:text-dark-text-secondary">
              {t('ui.batterySosProtected', 'SOS & emergency features always stay active')}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-lg bg-shakti-purple/15 px-2.5 py-1 text-[10px] font-bold text-shakti-purple dark:text-purple-300">
          {t(`ui.batteryProfile_${batteryProfile}`, batteryProfile)}
        </span>
      </div>

      <p
        data-testid="sos-telemetry-privacy-note"
        className="rounded-xl border border-stone/15 bg-off-white/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-stone dark:border-dark-border dark:bg-near-black/60 dark:text-dark-text-secondary"
      >
        {t(
          'ui.sosTelemetryPrivacyNote',
          'SOS alerts include only your GPS location, battery level, charging/health status (when available), device model, and a random Surakshak ID — never IMEI, IMSI, SIM serial, MAC address, or Advertising ID.',
        )}
      </p>

      {/* Quick Links to Diagnostics & Cloud Sync */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('diagnostics')}
          className="flex items-center gap-2.5 rounded-2xl border border-stone/15 bg-white p-3.5 text-left dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <Activity className="h-5 w-5 text-shakti-purple" />
          <div>
            <p className="text-xs font-bold text-ink dark:text-off-white">{t('common.diagnostics')}</p>
            <p className="text-[11px] text-stone dark:text-dark-text-secondary">{t('ui.gpsMicTtsNet')}</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('cloud-sync')}
          className="flex items-center gap-2.5 rounded-2xl border border-stone/15 bg-white p-3.5 text-left dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <Cloud className="h-5 w-5 text-shakti-purple" />
          <div>
            <p className="text-xs font-bold text-ink dark:text-off-white">{t('common.cloudSync')}</p>
            <p className="text-[11px] text-stone dark:text-dark-text-secondary">Firebase &amp; Privacy</p>
          </div>
        </button>
      </div>

      {/* A. Emergency Contacts */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="contacts"
          icon={Users}
          title="Emergency Contacts"
          subtitle={`${contacts.length} personal contact(s) configured`}
        />
        {openSections.contacts && (
          <div className="space-y-3 border-t border-stone/10 p-4 dark:border-dark-border">
            {contacts.length === 0 ? (
              <p className="text-xs text-stone dark:text-dark-text-secondary">
                No personal contacts added yet. Add at least one trusted contact for SOS alerts.
              </p>
            ) : (
              <div className="space-y-2">
                {contacts.map((c, idx) => {
                  const isPrimary = c.isPrimary ?? idx === 0;
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl bg-off-white px-3 py-2 dark:bg-near-black"
                    >
                      <div>
                        <p className="text-xs font-bold text-ink dark:text-off-white">
                          {c.name} {isPrimary ? '(Primary)' : ''}
                        </p>
                        <p className="text-[11px] text-stone">{maskPhone(c.phone)}</p>
                      </div>
                      {!isPrimary && (
                        <button
                          type="button"
                          onClick={() => setPrimaryContact(c.id)}
                          className="rounded-lg bg-shakti-purple/10 px-2.5 py-1 text-[11px] font-bold text-shakti-purple cursor-pointer"
                        >
                          {t('ui.setPrimary')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => onNavigate('emergency-contacts')}
              className="w-full rounded-xl bg-shakti-purple py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Manage Emergency Contacts
            </button>
          </div>
        )}
      </div>

      {/* B. SOS Settings */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="sos"
          icon={ShieldAlert}
          title="SOS & Emergency Dialer"
          subtitle={settings.sosEnabled ? 'SOS Active • ACTION_DIAL handoff' : 'SOS Disabled'}
        />
        {openSections.sos && (
          <div className="space-y-4 border-t border-stone/10 p-4 dark:border-dark-border">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">{t('ui.enableSosFeature')}</p>
                <p className="text-[11px] text-stone">{t('ui.enableSosDesc')}</p>
              </div>
              <input
                type="checkbox"
                checked={settings.sosEnabled}
                onChange={(e) => settings.updateSettings({ sosEnabled: e.target.checked })}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">{t('ui.autoDirectSms')}</p>
                <p className="text-[11px] text-stone">Uses SEND_SMS when granted; falls back to SMS composer otherwise</p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoDirectSmsEnabled}
                onChange={(e) => settings.updateSettings({ autoDirectSmsEnabled: e.target.checked })}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">{t('ui.autoPrimaryCall')}</p>
                <p className="text-[11px] text-stone">Uses CALL_PHONE when granted; falls back to ACTION_DIAL otherwise</p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoPrimaryCallEnabled}
                onChange={(e) => settings.updateSettings({ autoPrimaryCallEnabled: e.target.checked })}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">{t('ui.fallbackCall')}</p>
                <p className="text-[11px] text-stone">{t('ui.fallbackCallDesc')}</p>
              </div>
              <input
                type="checkbox"
                checked={settings.fallbackCallEnabled}
                onChange={(e) => settings.updateSettings({ fallbackCallEnabled: e.target.checked })}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>

            {isAndroidNativeApp() && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void SurakshakNative.requestSmsPermission()}
                  className="rounded-xl border border-stone/20 px-3 py-1.5 text-[11px] font-bold text-shakti-purple cursor-pointer"
                >
                  Grant SEND_SMS
                </button>
                <button
                  type="button"
                  onClick={() => void SurakshakNative.requestCallPermission()}
                  className="rounded-xl border border-stone/20 px-3 py-1.5 text-[11px] font-bold text-shakti-purple cursor-pointer"
                >
                  Grant CALL_PHONE
                </button>
              </div>
            )}

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">{t('ui.shakeToSos')}</p>
                <p className="text-[11px] text-stone">{t('ui.shakeToSosDesc')}</p>
              </div>
              <input
                type="checkbox"
                checked={shakeEnabled}
                onChange={(e) => setPreference('shakeEnabled', e.target.checked)}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">Low-Battery Auto Alert (&lt;20%)</p>
                <p className="text-[11px] text-stone">{t('ui.lowBatteryAlertDesc')}</p>
              </div>
              <input
                type="checkbox"
                checked={lowBatteryEnabled}
                onChange={(e) => setPreference('lowBatteryEnabled', e.target.checked)}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>

            <div className="space-y-2 rounded-2xl bg-off-white p-3 dark:bg-near-black">
              <p className="text-xs font-bold text-ink dark:text-off-white">
                Configured Emergency Call Number
              </p>
              <p className="text-[11px] text-stone">
                Surakshak uses ACTION_DIAL (opens your dialer without claiming an unattended call connected).
              </p>
              <div className="flex gap-2">
                <input
                  value={emergencyInput}
                  onChange={(e) => setEmergencyInput(e.target.value)}
                  className="flex-1 rounded-xl border border-stone/20 bg-white px-3 py-2 text-xs dark:border-dark-border dark:bg-charcoal dark:text-off-white"
                  placeholder="e.g. 112 or 10-digit mobile"
                />
                <button
                  type="button"
                  onClick={handleSaveEmergencyNumber}
                  className="rounded-xl bg-shakti-purple px-3 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
              {numberValidation.formatCategory === 'non_standard_configured' && (
                <div className="rounded-xl border border-saffron/40 bg-saffron/10 p-2.5 text-[11px] text-saffron">
                  <p className="font-semibold">
                    Notice: "{emergencyInput}" has {emergencyInput.replace(/\D/g, '').length} digits (not a standard 10-digit Indian mobile number). Digits are preserved without truncation.
                  </p>
                  {!settings.emergencyNumberVerifiedByUser ? (
                    <button
                      type="button"
                      onClick={() => {
                        settings.verifyConfiguredEmergencyNumber();
                        setEmergencyFeedback('Number verified by user for ACTION_DIAL.');
                      }}
                      className="mt-2 rounded-lg bg-saffron px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Verify &amp; Approve Number
                    </button>
                  ) : (
                    <p className="mt-1 font-bold text-forest-green">✓ Verified by user</p>
                  )}
                </div>
              )}
              {emergencyFeedback && (
                <p className="text-[11px] font-medium text-shakti-purple">{emergencyFeedback}</p>
              )}
              <button
                type="button"
                disabled={
                  !numberValidation.valid ||
                  (numberValidation.formatCategory === 'non_standard_configured' &&
                    !settings.emergencyNumberVerifiedByUser)
                }
                onClick={() => void placeCall(settings.configuredEmergencyNumber)}
                className="flex items-center gap-1.5 rounded-xl border border-stone/20 bg-white px-3 py-2 text-xs font-bold text-ink disabled:opacity-40 dark:border-dark-border dark:bg-charcoal dark:text-off-white cursor-pointer"
              >
                <PhoneCall className="h-3.5 w-3.5 text-forest-green" />
                Test Dialer Handoff (ACTION_DIAL)
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-ink dark:text-off-white">{t('ui.customSosTemplate')}</p>
              <textarea
                rows={2}
                value={customSosTemplate}
                onChange={(e) => setCustomSosTemplate(e.target.value)}
                placeholder="Optional template using {name}, {location}, {battery}"
                className="w-full rounded-xl border border-stone/20 bg-off-white px-3 py-2 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              />
              <p className="text-[11px] text-stone">
                {smsStats.charCount} chars • {smsStats.segments} segment(s) • {smsStats.isUnicode ? 'UCS-2' : 'GSM-7'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* C. Safe Journey Settings */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="journey"
          icon={Navigation}
          title="Safe Journey & Stationary Alert"
          subtitle={`Default ${settings.defaultJourneyDurationMinutes} min • Stop alert ${settings.stationaryAlertMinutes} min`}
        />
        {openSections.journey && (
          <div className="space-y-3 border-t border-stone/10 p-4 dark:border-dark-border">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">{t('ui.enableSafeJourney')}</span>
              <input
                type="checkbox"
                checked={settings.safeJourneyEnabled}
                onChange={(e) => settings.updateSettings({ safeJourneyEnabled: e.target.checked })}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">{t('ui.safeJourneyArrivalSms')}</span>
              <input
                type="checkbox"
                checked={notifyArrivalSms}
                onChange={(e) => setPreference('notifyArrivalSms', e.target.checked)}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">Suspicious Follow Detection</span>
              <input
                type="checkbox"
                checked={followDetectionEnabled}
                onChange={(e) => setPreference('followDetectionEnabled', e.target.checked)}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-ink dark:text-off-white">Default Journey Duration</span>
              <select
                value={settings.defaultJourneyDurationMinutes}
                onChange={(e) =>
                  settings.updateSettings({ defaultJourneyDurationMinutes: Number(e.target.value) })
                }
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value={30}>30 minutes</option>
                <option value={60}>1 hour (default)</option>
                <option value={90}>1.5 hours</option>
                <option value={120}>2 hours</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-ink dark:text-off-white">Stationary Alert Threshold</span>
              <select
                value={settings.stationaryAlertMinutes}
                onChange={(e) =>
                  settings.updateSettings({ stationaryAlertMinutes: Number(e.target.value) })
                }
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value={3}>3 minutes</option>
                <option value={5}>5 minutes (default)</option>
                <option value={10}>10 minutes</option>
              </select>
            </div>
            <p className="text-[11px] text-stone">
              Stationary detection uses GPS accuracy, freshness, and motion sensors so traffic stops or brief GPS loss do not trigger false alerts.
            </p>
          </div>
        )}
      </div>

      {/* D. Location Settings */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="location"
          icon={MapPin}
          title="Location & Permissions"
          subtitle={`GPS Status: ${gpsStatus}`}
        />
        {openSections.location && (
          <div className="space-y-3 border-t border-stone/10 p-4 dark:border-dark-border">
            <div className="rounded-xl bg-off-white p-3 text-xs dark:bg-near-black">
              <p>Precise Location: {nativePerms ? (nativePerms.fineLocation ? 'Granted' : 'Denied') : gpsStatus}</p>
              <p>Background Location: {nativePerms ? (nativePerms.backgroundLocation ? 'Granted' : 'Not granted') : 'Browser managed'}</p>
              <p>GPS Hardware: {nativePerms ? (nativePerms.gpsEnabled ? 'Enabled' : 'Disabled') : 'Managed by OS'}</p>
            </div>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">Allow Location Sharing</span>
              <input
                type="checkbox"
                checked={settings.locationSharingEnabled}
                onChange={(e) => settings.updateSettings({ locationSharingEnabled: e.target.checked })}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-ink dark:text-off-white">Update Frequency</span>
              <select
                value={settings.locationUpdateFrequencySeconds}
                onChange={(e) =>
                  settings.updateSettings({
                    locationUpdateFrequencySeconds: Number(e.target.value) as 15 | 30 | 60,
                  })
                }
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value={15}>{t('ui.every15s')}</option>
                <option value={30}>{t('ui.every30s')}</option>
                <option value={60}>{t('ui.every60s')}</option>
              </select>
            </div>
            {isAndroidNativeApp() && (
              <button
                type="button"
                onClick={() => void SurakshakNative.openAppSettings()}
                className="rounded-xl border border-stone/20 px-3 py-2 text-xs font-bold text-shakti-purple cursor-pointer"
              >
                Open Android App Permissions
              </button>
            )}
          </div>
        )}
      </div>

      {/* E. Voice Notification Settings (Bug 6) */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="voice"
          icon={voice.muted ? VolumeX : Volume2}
          title="Voice Notifications (TTS)"
          subtitle={
            !voice.enabled
              ? 'Disabled'
              : voice.muted
                ? 'Muted'
                : `Active (${voice.language === 'auto' ? 'Auto' : voice.language.toUpperCase()} • ${voice.speechRate}x)`
          }
        />
        {openSections.voice && (
          <div className="space-y-3 border-t border-stone/10 p-4 dark:border-dark-border">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">Enable Voice Notifications</span>
              <input
                type="checkbox"
                checked={voice.enabled}
                onChange={(e) => voice.setEnabled(e.target.checked)}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">Mute All Voice Notifications</span>
              <input
                type="checkbox"
                checked={voice.muted}
                onChange={(e) => voice.setMuted(e.target.checked)}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">Emergency Override When Muted</p>
                <p className="text-[11px] text-stone">Speak critical SOS alerts even if voice is muted</p>
              </div>
              <input
                type="checkbox"
                checked={voice.emergencyOverrideWhenMuted}
                onChange={(e) => voice.setEmergencyOverrideWhenMuted(e.target.checked)}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-ink dark:text-off-white">Voice Language</span>
              <select
                value={voice.language}
                onChange={(e) => voice.setLanguage(e.target.value as Language | 'auto')}
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value="auto">{t('ui.followAppLanguage')}</option>
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.native} ({l.englishName})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-ink dark:text-off-white">Speech Speed</span>
                <span>{voice.speechRate.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.5}
                step={0.05}
                value={voice.speechRate}
                onChange={(e) => voice.setSpeechRate(Number(e.target.value))}
                className="w-full accent-shakti-purple"
              />
            </div>

            <div className="space-y-2 rounded-xl bg-off-white p-3 dark:bg-near-black">
              <p className="text-[11px] font-bold uppercase text-stone">Alert Categories</p>
              {(
                [
                  ['emergency', 'Emergency & SOS Voice Alerts'],
                  ['safeJourney', 'Safe Journey Announcements'],
                  ['unsafeZone', 'Unsafe Zone Proximity Warnings'],
                  ['recording', 'Recording Status Announcements'],
                  ['batteryAndPermissions', 'Battery & Permission Warnings'],
                ] as Array<[VoiceCategory, string]>
              ).map(([cat, label]) => (
                <label key={cat} className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={voice.categories[cat]}
                    onChange={(e) => voice.setCategoryEnabled(cat, e.target.checked)}
                    className="h-4 w-4 accent-shakti-purple"
                  />
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                voiceNotificationService.announceEvent('test_voice', {
                  dedupeKey: `test_voice_${Date.now()}`,
                  category: 'emergency',
                  priority: 'high',
                  bypassDedupe: true,
                })
              }
              className="w-full rounded-xl bg-shakti-purple py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Test Voice Notification
            </button>
          </div>
        )}
      </div>

      {/* F. Recording Settings (Bug 7) */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="recording"
          icon={Mic}
          title="Recording & Evidence Vault"
          subtitle={`${recordings.length} local recording(s) • Private storage`}
        />
        {openSections.recording && (
          <div className="space-y-3 border-t border-stone/10 p-4 dark:border-dark-border">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">Enable Audio Recording Feature</span>
              <input
                type="checkbox"
                checked={settings.recordingEnabled}
                onChange={(e) => settings.updateSettings({ recordingEnabled: e.target.checked })}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-ink dark:text-off-white">Screen Leave Playback Policy</span>
              <select
                value={settings.recordingPlaybackPolicy}
                onChange={(e) =>
                  settings.updateSettings({
                    recordingPlaybackPolicy: e.target.value as 'stop_on_leave' | 'continue',
                  })
                }
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value="stop_on_leave">{t('ui.stopOnLeavingScreen')}</option>
                <option value="continue">{t('ui.continuePlayback')}</option>
              </select>
            </div>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">Cloud Backup Opt-In</p>
                <p className="text-[11px] text-stone">Off by default. Requires separate approval per file.</p>
              </div>
              <input
                type="checkbox"
                checked={settings.recordingCloudBackupConsent}
                onChange={(e) =>
                  settings.updateSettings({ recordingCloudBackupConsent: e.target.checked })
                }
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <button
              type="button"
              onClick={() => onNavigate('silent-recording')}
              className="w-full rounded-xl bg-shakti-purple/10 py-2.5 text-xs font-bold text-shakti-purple cursor-pointer"
            >
              Open Recording History &amp; Player
            </button>
          </div>
        )}
      </div>

      {/* G. Fake Call Settings */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="fakecall"
          icon={PhoneCall}
          title="Fake Call Settings (Simulated)"
          subtitle={`Caller: ${settings.defaultCallerName} • Profile: ${settings.fakeCallVoiceProfile}`}
        />
        {openSections.fakecall && (
          <div className="space-y-3 border-t border-stone/10 p-4 dark:border-dark-border">
            <p className="text-[11px] text-stone">
              Fake Call is a simulated safety tool for exiting uncomfortable situations and does not contact real emergency services. Long-press voice profile switching remains active during calls.
            </p>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">Enable Fake Call</span>
              <input
                type="checkbox"
                checked={settings.fakeCallEnabled}
                onChange={(e) => settings.updateSettings({ fakeCallEnabled: e.target.checked })}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-ink dark:text-off-white">Auto Greeting &amp; Conversation</span>
              <input
                type="checkbox"
                checked={settings.fakeCallAutoConversation}
                onChange={(e) =>
                  settings.updateSettings({ fakeCallAutoConversation: e.target.checked })
                }
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-ink dark:text-off-white">Default Voice Profile</span>
              <select
                value={settings.fakeCallVoiceProfile}
                onChange={(e) =>
                  settings.updateSettings({
                    fakeCallVoiceProfile: e.target.value as 'mother' | 'sister' | 'friend',
                  })
                }
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value="mother">{t('ui.roleMother')}</option>
                <option value="sister">{t('ui.roleSister')}</option>
                <option value="friend">{t('ui.roleFriend')}</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* H. Nearby Help Settings */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="nearby"
          icon={Shield}
          title="Nearby Help Settings"
          subtitle={`Search radius: ${settings.nearbyHelpRadiusMeters / 1000} km`}
        />
        {openSections.nearby && (
          <div className="space-y-3 border-t border-stone/10 p-4 dark:border-dark-border">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-ink dark:text-off-white">Search Radius</span>
              <select
                value={settings.nearbyHelpRadiusMeters}
                onChange={(e) =>
                  settings.updateSettings({
                    nearbyHelpRadiusMeters: Number(e.target.value) as 2000 | 5000 | 10000,
                  })
                }
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value={2000}>2 km</option>
                <option value={5000}>5 km (default)</option>
                <option value={10000}>10 km</option>
              </select>
            </div>
            {(
              [
                ['police', 'Police Stations'],
                ['hospital', 'Hospitals'],
                ['fire_station', 'Fire Stations'],
                ['pharmacy', 'Pharmacies'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings.nearbyHelpCategories[key]}
                  onChange={(e) =>
                    settings.updateSettings({
                      nearbyHelpCategories: {
                        ...settings.nearbyHelpCategories,
                        [key]: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 accent-shakti-purple"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* I. Privacy, Security & Disguise */}
      <div className="overflow-hidden rounded-3xl border border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal">
        <SectionHeader
          id="privacy"
          icon={Lock}
          title="Privacy, Security & Disguise"
          subtitle={disguiseEnabled ? 'Disguise PIN Armed' : 'Local-first privacy'}
        />
        {openSections.privacy && (
          <div className="space-y-4 border-t border-stone/10 p-4 dark:border-dark-border">
            <div className="space-y-2 rounded-2xl bg-off-white p-3 dark:bg-near-black">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-ink dark:text-off-white">
                  <Calculator className="h-4 w-4 text-shakti-purple" />
                  Calculator Disguise Mode
                </span>
                <button
                  type="button"
                  onClick={onOpenDisguise}
                  className="rounded-lg bg-shakti-purple/10 px-2.5 py-1 text-[11px] font-bold text-shakti-purple cursor-pointer"
                >
                  Launch Now
                </button>
              </div>
              <form onSubmit={(e) => void handleSavePin(e)} className="flex gap-2">
                <input
                  type="password"
                  maxLength={APP_CONFIG.DISGUISE_PIN_LENGTH}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Set 4-digit PIN"
                  className="flex-1 rounded-xl border border-stone/20 bg-white px-3 py-1.5 text-xs dark:border-dark-border dark:bg-charcoal dark:text-off-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-shakti-purple px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Save PIN
                </button>
              </form>
              {pinSaved && (
                <p className="text-[11px] font-semibold text-forest-green">
                  Disguise PIN hashed (SHA-256) and saved!
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setExportPreview(settings.exportUserDataJson())}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone/20 py-2.5 text-xs font-bold text-ink dark:border-dark-border dark:text-off-white cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export Data
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone/20 py-2.5 text-xs font-bold text-stone cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Defaults
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteData(true)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-error-red/10 py-2.5 text-xs font-bold text-error-red cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Local Data
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Export Data Preview Modal */}
      {exportPreview && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-extrabold text-ink dark:text-off-white">Exported Safety Data</h3>
            <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-off-white p-3 text-[11px] dark:bg-near-black">
              {exportPreview}
            </pre>
            <button
              type="button"
              onClick={() => setExportPreview(null)}
              className="mt-4 w-full rounded-xl bg-shakti-purple py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {confirmReset && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-extrabold text-ink dark:text-off-white">Reset Settings to Default?</h3>
            <p className="mt-2 text-xs text-stone">Your contacts and recordings will be preserved.</p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="flex-1 rounded-xl border border-stone/20 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  settings.resetToDefaults();
                  setConfirmReset(false);
                }}
                className="flex-1 rounded-xl bg-shakti-purple py-2 text-xs font-bold text-white cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Local Data Confirmation Modal */}
      {confirmDeleteData && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-extrabold text-error-red">Delete All Local Data?</h3>
            <p className="mt-2 text-xs text-stone">
              This removes all locally stored contacts, recording metadata, SMS history, and preferences.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteData(false)}
                className="flex-1 rounded-xl border border-stone/20 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  settings.deleteAllLocalUserData();
                  setConfirmDeleteData(false);
                }}
                className="flex-1 rounded-xl bg-error-red py-2 text-xs font-bold text-white cursor-pointer"
              >
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
