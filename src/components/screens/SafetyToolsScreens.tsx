import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Cloud,
  CloudOff,
  Edit3,
  Eye,
  FileWarning,
  Globe,
  Lock,
  Mic,
  MicOff,
  Pause,
  PhoneCall,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  ShieldAlert,
  Square,
  Star,
  Trash2,
  Unlock,
  UserPlus,
  X,
  FileText,
  Video,
  Headphones,
  MessageSquare,
  MapPin,
  Flag,
  Heart,
  Upload,
  Download,
  Send,
  Trash,
  Copy,
  ExternalLink,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Bell,
  BellOff,
  UserCheck,
  UserX,
  Shield,
  Clock,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG, SAFE_CHECKIN_INTERVAL_OPTIONS_MINUTES } from '@/constants/config';
import { PREDEFINED_EMERGENCY_NUMBERS } from '@/constants/emergency-numbers';
import { publishConfirmedIncidentToCommunity } from '@/services/community/community-feed.service';
import {
  buildTranscriptionRecord,
  dispatchIncidentToRecipients,
  formatIncidentSummaryMessage,
  type IncidentSendPhase,
  uploadPrivateIncidentAttachment,
} from '@/services/incident/incident-comm.service';
import { UNSAFE_AREA_CATEGORIES, UNSAFE_CATEGORY_LABEL_KEY } from '@/constants/map';
import { STORAGE_KEYS } from '@/constants/storage';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { getActiveCheckInAdapter, type CheckInPlatformStatus } from '@/services/checkin/checkin.adapters';
import { attachmentService, type ProcessedAttachment } from '@/services/attachment/attachment.service';
import { transcriptionService, type TranscriptionLanguage } from '@/services/transcription/transcription.service';
import { translateToEnglish } from '@/services/transcription/translation.service';
import {
  recordingService,
  saveAudioBlob,
  type PlaybackStateSnapshot,
} from '@/services/recording/recording.service';
import { useAlertHistoryStore, filterAlertEvents } from '@/stores/alert-history.store';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useRadarStore } from '@/stores/radar.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useUserStore } from '@/stores/user.store';
import type {
  IncidentEvidencePhoto,
  IncidentReport,
  IncidentStatus,
  UnsafeAreaCategory,
  IncidentAttachment,
  IncidentSeverity,
  SafetyStatus,
  VoiceTranscription,
  AttachmentType,
} from '@/types/location.types';
import type { UnifiedAlertEvent } from '@/types/alert-history.types';
import { formatDuration, formatSecondsAsClock, formatTimestamp } from '@/utils/date.utils';
import { getLocationUrl } from '@/utils/location.utils';
import { formatIndianPhone, maskPhone, placeCall, validateIndianPhone } from '@/utils/phone.utils';
import { calculateSMSCharacterCount } from '@/utils/sms.utils';

interface ScreenProps {
  onBack: () => void;
}

export function EmergencyContactsScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const contacts = useUserStore((s) => s.emergencyContacts);
  const addEmergencyContact = useUserStore((s) => s.addEmergencyContact);
  const updateEmergencyContact = useUserStore((s) => s.updateEmergencyContact);
  const setPrimaryContact = useUserStore((s) => s.setPrimaryContact);
  const setSecondaryContact = useUserStore((s) => s.setSecondaryContact);
  const removeEmergencyContact = useUserStore((s) => s.removeEmergencyContact);

  const personalContacts = contacts.filter((c) => !c.isPredefined);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleAddOrUpdate = (e: React.FormEvent): void => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter a valid contact name.');
      return;
    }
    if (!validateIndianPhone(phone)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    if (editingId) {
      updateEmergencyContact(editingId, {
        name: name.trim(),
        phone: formatIndianPhone(phone),
        relationship: relationship.trim() || 'Trusted Contact',
      });
      setEditingId(null);
    } else {
      addEmergencyContact({
        name: name.trim(),
        phone: formatIndianPhone(phone),
        relationship: relationship.trim() || 'Trusted Contact',
      });
    }
    setName('');
    setPhone('');
    setRelationship('');
    setError(null);
  };

  const startEdit = (contact: (typeof personalContacts)[number]): void => {
    setEditingId(contact.id);
    setName(contact.name);
    setPhone(contact.phone);
    setRelationship(contact.relationship);
    setError(null);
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
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
            {t('home.emergencyContacts')}
          </h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Select a Primary contact for SOS call handoff and Secondary contacts for alerts
          </p>
        </div>
      </div>

      <form
        onSubmit={handleAddOrUpdate}
        className="space-y-3 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex items-center justify-between text-sm font-bold text-ink dark:text-off-white">
          <span className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-shakti-purple" />
            {editingId ? 'Edit Trusted Contact' : 'Add Trusted Contact'}
          </span>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setName('');
                setPhone('');
                setRelationship('');
                setError(null);
              }}
              className="text-xs font-semibold text-stone hover:underline cursor-pointer"
            >
              {t('ui.cancelEdit')}
            </button>
          )}
        </div>
        {error && (
          <p className="rounded-xl bg-error-red/10 px-3 py-2 text-xs font-medium text-error-red">
            {error}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (e.g. Mother)"
            className="rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile"
            className="rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
          <input
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            placeholder="Relationship (Mother, Sister)"
            className="rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
        </div>
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-xl bg-shakti-purple px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {editingId ? 'Update Contact' : 'Save Contact'}
        </button>
      </form>

      <div className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          Personal Contacts ({personalContacts.length})
        </h2>
        {personalContacts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone/25 bg-white p-6 text-center text-xs text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary">
            No personal contacts saved yet. Add at least 1 trusted contact above.
          </div>
        ) : (
          personalContacts.map((contact, idx) => {
            const isPrimary = contact.isPrimary ?? idx === 0;
            return (
              <div
                key={contact.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-ink dark:text-off-white">{contact.name}</p>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isPrimary
                          ? 'bg-shakti-purple/15 text-shakti-purple'
                          : 'bg-stone/10 text-stone dark:text-dark-text-secondary'
                      }`}
                    >
                      {isPrimary ? 'Primary' : 'Secondary'}
                    </span>
                  </div>
                  <p className="text-xs text-stone dark:text-dark-text-secondary">
                    {maskPhone(contact.phone)} • {contact.relationship}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {!isPrimary && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPrimaryContact(contact.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-shakti-purple/10 px-2.5 py-1.5 text-[11px] font-semibold text-shakti-purple cursor-pointer"
                        title="Set as Primary"
                      >
                        <Star className="h-3.5 w-3.5" />
                        {t('ui.setPrimary')}
                      </button>
                      {!contact.isSecondary && (
                        <button
                          type="button"
                          onClick={() => setSecondaryContact(contact.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-stone/10 px-2.5 py-1.5 text-[11px] font-semibold text-ink dark:text-off-white cursor-pointer"
                        >
                          {t('safetyWorkflow.setSecondary', 'Set Secondary')}
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(contact)}
                    className="rounded-xl bg-stone/10 p-2 text-ink dark:text-off-white cursor-pointer"
                    title="Edit"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void placeCall(contact.phone)}
                    className="rounded-xl bg-forest-green/10 p-2 text-forest-green cursor-pointer"
                    title="Call"
                  >
                    <PhoneCall className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(contact.id)}
                    className="rounded-xl bg-error-red/10 p-2 text-error-red cursor-pointer"
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-bold text-ink dark:text-off-white">
              {t('ui.removeContactTitle')}
            </h3>
            <p className="mt-2 text-xs text-stone dark:text-dark-text-secondary">
              This contact will no longer receive SOS alerts or quick call handoffs.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 rounded-xl border border-stone/20 py-2 text-xs font-semibold text-stone cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  removeEmergencyContact(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="flex-1 rounded-xl bg-error-red py-2 text-xs font-bold text-white cursor-pointer"
              >
                {t('ui.removeContact')}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          {t('ui.govHelplinesProtected')}
        </h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {PREDEFINED_EMERGENCY_NUMBERS.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between rounded-2xl border border-stone/15 bg-white px-4 py-3 dark:border-dark-border dark:bg-charcoal"
            >
              <div>
                <p className="text-sm font-semibold text-ink dark:text-off-white">{h.name}</p>
                <p className="text-xs font-bold text-primary-red">{h.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => void placeCall(h.phone)}
                className="rounded-xl bg-primary-red/10 p-2 text-primary-red cursor-pointer"
              >
                <PhoneCall className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SafeCheckinScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.womenSafetyUser?.userId ?? 'guest_user');
  const contacts = useUserStore((s) => s.emergencyContacts).filter((c) => !c.isPredefined);
  const checkInActive = useSafetyStore((s) => s.checkInActive);
  const checkInState = useSafetyStore((s) => s.checkInState);
  const checkInIntervalMinutes = useSafetyStore((s) => s.checkInIntervalMinutes);
  const nextCheckInAt = useSafetyStore((s) => s.nextCheckInAt);
  const checkInMissedCount = useSafetyStore((s) => s.checkInMissedCount);
  const checkInConfig = useSafetyStore((s) => s.checkInConfig);
  const checkInReminders = useSafetyStore((s) => s.checkInReminders);
  const checkInEscalations = useSafetyStore((s) => s.checkInEscalations);
  const stationaryState = useSafetyStore((s) => s.stationaryState);
  const stationaryAlertCount = useSafetyStore((s) => s.stationaryAlertCount);
  const resetStationaryAlertCount = useSafetyStore((s) => s.resetStationaryAlertCount);
  const lastGpsRejectionReason = useSafetyStore((s) => s.lastGpsRejectionReason);
  const startSafeCheckIn = useSafetyStore((s) => s.startSafeCheckIn);
  const respondToCheckIn = useSafetyStore((s) => s.respondToCheckIn);
  const stopSafeCheckIn = useSafetyStore((s) => s.stopSafeCheckIn);
  const updateCheckInConfig = useSafetyStore((s) => s.updateCheckInConfig);
  const triggerCheckInReminder = useSafetyStore((s) => s.triggerCheckInReminder);
  const clearCheckInHistory = useSafetyStore((s) => s.clearCheckInHistory);
  const motionMonitoringEnabled = useSafetyStore((s) => s.motionMonitoringEnabled);
  const setMotionMonitoringEnabled = useSafetyStore((s) => s.setMotionMonitoringEnabled);
  const latestMotion = useSafetyStore((s) => s.latestMotion);

  const [selectedInterval, setSelectedInterval] = useState<number>(checkInIntervalMinutes);
  const [stationaryEnabled, setStationaryEnabled] = useState<boolean>(
    checkInConfig.stationaryDetectionEnabled,
  );
  const [repeatSeconds, setRepeatSeconds] = useState<number>(checkInConfig.reminderRepeatSeconds);
  const [locationSharingEnabled, setLocationSharingEnabled] = useState<boolean>(
    checkInConfig.locationSharingEnabled,
  );
  const [autoEscalateConsent, setAutoEscalateConsent] = useState<boolean>(
    checkInConfig.autoEscalateConsent,
  );
  const [platformStatus, setPlatformStatus] = useState<CheckInPlatformStatus | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    void getActiveCheckInAdapter().getStatus().then(setPlatformStatus);
  }, []);

  useEffect(() => {
    if (!checkInActive) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [checkInActive]);

  const remaining = nextCheckInAt ? Math.max(0, Math.floor((nextCheckInAt - now) / 1000)) : 0;
  const stationaryPct = Math.min(
    100,
    Math.round(
      (stationaryState.stationaryDurationMs / checkInConfig.stationaryThresholdMs) * 100,
    ),
  );

  const handleStart = (): void => {
    const consentAcceptedAt = autoEscalateConsent ? Date.now() : null;
    const sessionId = startSafeCheckIn(
      selectedInterval,
      contacts.map((c) => c.id),
      {
        stationaryDetectionEnabled: stationaryEnabled,
        reminderRepeatSeconds: repeatSeconds,
        locationSharingEnabled,
        autoEscalateConsent,
        consentAcceptedAt,
      },
    );

    if (isAndroidNativeApp()) {
      void SurakshakNative.requestLocationPermissions()
        .then(() => SurakshakNative.requestNotificationPermission())
        .then(() =>
          SurakshakNative.startSafeCheckinService({
            sessionId,
            intervalMinutes: selectedInterval,
            stationaryEnabled,
            autoEscalateConsent,
            repeatSeconds,
          }),
        )
        .catch(() => undefined);
    }

    if (typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      void fetch('/api/checkin/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userId,
        },
        body: JSON.stringify({
          id: sessionId,
          intervalMinutes: selectedInterval,
          stationaryDetectionEnabled: stationaryEnabled,
          autoEscalateConsent,
          consentAcceptedAt,
          locationSharingEnabled,
          state: 'monitoring',
          startedAt: Date.now(),
        }),
      }).catch(() => undefined);
    }
  };

  return (
    <div className="space-y-5 pb-6">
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
            <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
              {t('home.safeCheckin')}
            </h1>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              5-minute stationary detection, reminders & consented escalation
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#0284C7]/15 px-2.5 py-1 text-[10px] font-bold uppercase text-[#0284C7]">
          {checkInState.replace('_', ' ')}
        </span>
      </div>

      {/* Platform Limitation & Permission Disclosure */}
      {platformStatus && (
        <div className="rounded-2xl border border-saffron/35 bg-saffron/10 p-3.5 text-xs text-ink dark:text-off-white">
          <p className="font-bold">
            {platformStatus.platform === 'android' ? 'Android Foreground Service' : 'Web Monitoring Notice'} (
            {platformStatus.permissionState === 'denied' ? 'GPS Permission Denied' : `GPS: ${platformStatus.permissionState}`})
          </p>
          <p className="mt-1 text-[11px] text-stone dark:text-dark-text-secondary">
            {platformStatus.disclosure}
          </p>
          {platformStatus.platform === 'android' && platformStatus.batteryOptimizedWarning && (
            <button
              type="button"
              onClick={() => void SurakshakNative.openBatteryOptimizationSettings()}
              className="mt-2 rounded-lg bg-saffron px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              {t('ui.disableBatteryOpt')}
            </button>
          )}
        </div>
      )}

      {checkInActive ? (
        <div className="space-y-4 rounded-3xl border border-forest-green/40 bg-white p-6 dark:border-dark-border dark:bg-charcoal">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-forest-green">
              Check-In Active ({formatDuration(checkInIntervalMinutes)} interval)
            </p>
            <p className="mt-1 font-mono text-4xl font-black text-ink tabular-nums dark:text-off-white">
              {formatSecondsAsClock(remaining)}
            </p>
            <p className="mt-1 text-[11px] text-stone dark:text-dark-text-secondary">
              Missed reminders: {checkInMissedCount} / {checkInConfig.maxMissedReminders} •{' '}
              {checkInConfig.autoEscalateConsent ? 'Auto-escalation ON' : 'Auto-escalation OFF'}
            </p>
          </div>

          {checkInConfig.stationaryDetectionEnabled && (
            <div className="rounded-2xl bg-off-white p-3.5 dark:bg-near-black">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span>5-Min Stationary Monitor</span>
                <span>{stationaryPct}% • Alerts: {stationaryAlertCount}</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone/20">
                <div
                  className="h-full bg-[#0284C7] transition-all"
                  style={{ width: `${stationaryPct}%` }}
                />
              </div>
              {stationaryAlertCount > 0 && (
                <button
                  type="button"
                  onClick={resetStationaryAlertCount}
                  className="mt-1.5 text-[11px] font-semibold text-shakti-purple underline cursor-pointer"
                >
                  Reset Stationary Counter ({stationaryAlertCount})
                </button>
              )}
              {lastGpsRejectionReason && (
                <p className="mt-1.5 text-[11px] text-saffron">
                  Filtered GPS fix: {lastGpsRejectionReason.replace('_', ' ')}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between rounded-2xl border border-stone/15 px-3.5 py-2.5 text-xs dark:border-dark-border">
            <span className="font-medium text-ink dark:text-off-white">
              {t('ui.shareGpsEscalations')}
            </span>
            <input
              type="checkbox"
              checked={checkInConfig.locationSharingEnabled}
              onChange={(e) => updateCheckInConfig({ locationSharingEnabled: e.target.checked })}
              className="accent-shakti-purple"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => respondToCheckIn('safe')}
              className="flex items-center justify-center gap-2 rounded-xl bg-forest-green py-3 text-sm font-bold text-white cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              I AM SAFE
            </button>
            <button
              type="button"
              onClick={() => respondToCheckIn('help')}
              className="flex items-center justify-center gap-2 rounded-xl bg-error-red py-3 text-sm font-bold text-white cursor-pointer"
            >
              I NEED HELP
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => triggerCheckInReminder('interval_elapsed')}
              className="flex-1 rounded-xl border border-stone/25 py-2.5 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white cursor-pointer"
            >
              {t('ui.testReminderPrompt')}
            </button>
            <button
              type="button"
              onClick={() => {
                stopSafeCheckIn();
                if (isAndroidNativeApp()) {
                  void SurakshakNative.stopSafeCheckinService();
                }
              }}
              className="flex-1 rounded-xl border border-stone/25 py-2.5 text-xs font-semibold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
            >
              {t('ui.stopSession')}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 rounded-3xl border border-stone/15 bg-white p-6 dark:border-dark-border dark:bg-charcoal">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              Check-In Interval
            </p>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {SAFE_CHECKIN_INTERVAL_OPTIONS_MINUTES.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setSelectedInterval(mins)}
                  className={`rounded-xl border py-2.5 text-xs font-bold cursor-pointer ${
                    selectedInterval === mins
                      ? 'border-[#0284C7] bg-[#0284C7] text-white'
                      : 'border-stone/20 text-ink dark:border-dark-border dark:text-off-white'
                  }`}
                >
                  {formatDuration(mins)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              {t('ui.repeatReminderInterval')}
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[30, 60, 120].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setRepeatSeconds(sec)}
                  className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                    repeatSeconds === sec
                      ? 'border-shakti-purple bg-shakti-purple text-white'
                      : 'border-stone/20 text-ink dark:border-dark-border dark:text-off-white'
                  }`}
                >
                  Every {sec}s
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 text-xs font-medium text-ink dark:text-off-white">
            <span>5-minute stationary GPS detection (filters drift)</span>
            <input
              type="checkbox"
              checked={stationaryEnabled}
              onChange={(e) => setStationaryEnabled(e.target.checked)}
              className="accent-shakti-purple"
            />
          </label>

          <label className="flex items-center justify-between gap-2 text-xs font-medium text-ink dark:text-off-white">
            <span>{t('ui.includeGpsCheckin')}</span>
            <input
              type="checkbox"
              checked={locationSharingEnabled}
              onChange={(e) => setLocationSharingEnabled(e.target.checked)}
              className="accent-shakti-purple"
            />
          </label>

          <label className="flex items-start gap-2.5 rounded-2xl border border-stone/20 bg-off-white p-3.5 text-xs dark:border-dark-border dark:bg-near-black">
            <input
              type="checkbox"
              checked={autoEscalateConsent}
              onChange={(e) => setAutoEscalateConsent(e.target.checked)}
              className="mt-0.5 accent-error-red"
            />
            <span>
              <strong className="block text-ink dark:text-off-white">
                {t('ui.explicitEscalationConsent')}
              </strong>
              <span className="text-[11px] text-stone dark:text-dark-text-secondary">
                If I miss {checkInConfig.maxMissedReminders} consecutive reminders, prepare an
                emergency alert for my {contacts.length} configured contact(s). Leave unchecked to
                never escalate automatically.
              </span>
            </span>
          </label>

          <button
            type="button"
            onClick={handleStart}
            className="w-full rounded-xl bg-[#0284C7] py-3.5 text-sm font-bold text-white shadow cursor-pointer"
          >
            {t('ui.startSafeCheckin')}
          </button>
        </div>
      )}

      {/* Real-Time Walking Detection Card */}
      <div className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-ink dark:text-off-white">
              Real-Time Walking Detection
            </p>
            <p className="text-[11px] text-stone dark:text-dark-text-secondary">
              Accelerometer + GPS speed fusion (integrated with Safe Check-In)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMotionMonitoringEnabled(!motionMonitoringEnabled)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
              motionMonitoringEnabled || checkInActive
                ? 'bg-forest-green text-white'
                : 'bg-shakti-purple text-white'
            }`}
          >
            {checkInActive
              ? 'Active (Check-In)'
              : motionMonitoringEnabled
                ? 'Stop Sensor'
                : 'Start Sensor'}
          </button>
        </div>

        {latestMotion ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-off-white px-3 py-2 text-xs dark:bg-near-black">
            <span className="font-bold uppercase text-shakti-purple">
              {latestMotion.isVehicleLikely
                ? 'VEHICLE / NON-WALKING'
                : latestMotion.sensorAvailable
                  ? latestMotion.state
                  : 'SENSOR UNAVAILABLE'}
            </span>
            <span className="font-mono text-[11px] text-stone dark:text-dark-text-secondary">
              Conf: {Math.round(latestMotion.confidence * 100)}% • Cadence:{' '}
              {latestMotion.cadenceHz.toFixed(1)} Hz
            </span>
          </div>
        ) : (
          <p className="mt-2 text-[11px] text-stone dark:text-dark-text-secondary">
            {motionMonitoringEnabled || checkInActive
              ? 'Waiting for motion sensor samples...'
              : 'Sensor monitoring stopped.'}
          </p>
        )}
      </div>

      {/* Reminder & Escalation History */}
      {(checkInReminders.length > 0 || checkInEscalations.length > 0) && (
        <div className="space-y-2.5 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
              {t('ui.reminderEscalationLog')}
            </h2>
            <button
              type="button"
              onClick={clearCheckInHistory}
              className="text-[11px] font-semibold text-error-red hover:underline cursor-pointer"
            >
              {t('ui.clearLog')}
            </button>
          </div>
          {checkInEscalations.slice(0, 5).map((esc) => (
            <div
              key={esc.id}
              className="rounded-xl border border-error-red/25 bg-error-red/5 p-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-error-red uppercase">
                  Escalation ({esc.status.replace('_', ' ')})
                </span>
                <span className="text-[11px] text-stone">
                  {formatTimestamp(new Date(esc.timestamp))}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-stone dark:text-dark-text-secondary">
                Reason: {esc.triggerReason.replace(/_/g, ' ')} • Recipients:{' '}
                {esc.recipientPhones.length}
              </p>
            </div>
          ))}
          {checkInReminders.slice(0, 5).map((rem) => (
            <div
              key={rem.id}
              className="flex items-center justify-between rounded-xl bg-off-white px-3 py-2 text-[11px] dark:bg-near-black"
            >
              <span>
                {rem.reason.replace(/_/g, ' ')} •{' '}
                <strong>{rem.response ? rem.response.toUpperCase() : 'PENDING'}</strong>
              </span>
              <span className="text-stone">{formatTimestamp(new Date(rem.triggeredAt))}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SilentRecordingScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const currentLocation = useLocationStore((s) => s.currentLocation);
  const recordings = useSafetyStore((s) => s.recordings);
  const addRecording = useSafetyStore((s) => s.addRecording);
  const toggleRecordingProtection = useSafetyStore((s) => s.toggleRecordingProtection);
  const updateRecordingMetadata = useSafetyStore((s) => s.updateRecordingMetadata);

  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [note, setNote] = useState('');
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [permState, setPermState] = useState<'unknown' | 'granted' | 'denied' | 'unavailable'>('unknown');
  const [consentAccepted, setConsentAccepted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.RECORDING_CONSENT_ACCEPTED) === 'true';
    } catch {
      return false;
    }
  });
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [playback, setPlayback] = useState<PlaybackStateSnapshot>(() => recordingService.getState());
  const [backupTargetId, setBackupTargetId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [protectionBlockedMsg, setProtectionBlockedMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);
  const isRecordingRef = useRef(false);

  useEffect(() => {
    const unsub = recordingService.subscribe(setPlayback);
    void recordingService.checkMicrophonePermission().then((st) => {
      if (st === 'granted' || st === 'denied' || st === 'unavailable') {
        setPermState(st);
      }
    });
    return () => {
      unsub();
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      void recordingService.handleScreenLeave();
    };
  }, []);

  const acceptConsent = (): void => {
    try {
      localStorage.setItem(STORAGE_KEYS.RECORDING_CONSENT_ACCEPTED, 'true');
    } catch {
      // ignore
    }
    setConsentAccepted(true);
    setShowConsentModal(false);
    void beginRecording();
  };

  const handleStartClick = (): void => {
    setRecordingError(null);
    if (!consentAccepted) {
      setShowConsentModal(true);
      return;
    }
    void beginRecording();
  };

  const beginRecording = async (): Promise<void> => {
    setRecordingError(null);
    const hasPerm = await recordingService.requestMicrophonePermission();
    if (!hasPerm) {
      setPermState('denied');
      setRecordingError(
        'Microphone permission denied. Recording cannot start without your explicit microphone permission.',
      );
      return;
    }
    setPermState('granted');
    await recordingService.stop();

    secondsRef.current = 0;
    setSeconds(0);
    chunksRef.current = [];

    if (isAndroidNativeApp()) {
      const started = await SurakshakNative.startAudioRecording();
      if (!started.started) {
        setRecordingError(started.error ?? 'Unable to start native audio recording.');
        return;
      }
      setIsRecording(true);
      isRecordingRef.current = true;
      recordingService.notifyRecordingStarted();
      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
      }, 1000);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setPermState('unavailable');
      setRecordingError('Audio recording is not supported on this browser/device.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const recId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const ext = (blob.type || 'audio/webm').includes('mp4') ? 'm4a' : 'webm';
        const audioUrl = typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(blob) : undefined;
        void saveAudioBlob(recId, blob).then((savedToIdb) => {
          addRecording({
            id: recId,
            filename: `${recId}.${ext}`,
            durationSeconds: Math.max(1, secondsRef.current),
            sizeBytes: blob.size,
            mimeType: blob.type || 'audio/webm',
            note: note.trim() || 'Safety Audio Evidence',
            audioUrl,
            storageBackend: savedToIdb ? 'indexeddb' : 'memory',
            uploadStatus: 'local_only',
            protectionStatus: 'standard',
            consentStatus: 'granted',
            locationUrl: currentLocation
              ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
              : undefined,
          });
          setNote('');
        });
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      isRecordingRef.current = true;
      recordingService.notifyRecordingStarted();
      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
      }, 1000);
    } catch (err) {
      setRecordingError(
        err instanceof Error ? err.message : 'Microphone access failed. Recording did not start.',
      );
    }
  };

  const stopRecording = async (): Promise<void> => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    isRecordingRef.current = false;

    if (isAndroidNativeApp()) {
      const res = await SurakshakNative.stopAudioRecording();
      recordingService.notifyRecordingStopped();
      if (res.stopped && res.localPath) {
        addRecording({
          id: res.recordingId || `rec_${Date.now()}`,
          filename: res.filename || 'recording.m4a',
          localPath: res.localPath,
          durationSeconds: Math.max(1, Math.round((res.durationMs || secondsRef.current * 1000) / 1000)),
          sizeBytes: res.sizeBytes,
          mimeType: res.mimeType || 'audio/mp4',
          note: note.trim() || 'Safety Audio Evidence',
          storageBackend: 'android_private',
          uploadStatus: 'local_only',
          protectionStatus: 'standard',
          consentStatus: 'granted',
          locationUrl: currentLocation
            ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
            : undefined,
        });
        setNote('');
      }
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
      recordingService.notifyRecordingStopped();
    }
  };

  const handleDelete = async (id: string, force = false): Promise<void> => {
    const target = recordings.find((r) => r.id === id);
    if (!target) return;
    const res = await recordingService.deleteRecording(target, force);
    if (!res.deleted && res.reason === 'protected_evidence') {
      setProtectionBlockedMsg(
        'This recording is marked as Protected Evidence. Unprotect it first before deleting.',
      );
      setDeleteConfirmId(null);
      return;
    }
    setDeleteConfirmId(null);
  };

  const handleConfirmCloudBackup = (id: string): void => {
    // Explicit opt-in backup; actual upload requires configured Firebase Storage
    updateRecordingMetadata(id, { uploadStatus: 'pending_consent', consentStatus: 'granted' });
    setBackupTargetId(null);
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
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
            {t('home.silentRecording')}
          </h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Private local audio evidence capture &amp; playback
          </p>
        </div>
      </div>

      {permState === 'denied' && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-error-red/30 bg-error-red/10 p-3.5 text-xs text-error-red">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{t('ui.micPermissionDenied')}</span>
          </div>
          {isAndroidNativeApp() && (
            <button
              type="button"
              onClick={() => void SurakshakNative.openAppSettings()}
              className="shrink-0 rounded-lg bg-error-red px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
            >
              Open Settings
            </button>
          )}
        </div>
      )}

      {recordingError && (
        <div className="rounded-2xl border border-error-red/30 bg-error-red/10 p-3 text-xs font-medium text-error-red">
          {recordingError}
        </div>
      )}

      {protectionBlockedMsg && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-saffron/40 bg-saffron/10 p-3 text-xs font-medium text-saffron">
          <span>{protectionBlockedMsg}</span>
          <button
            type="button"
            onClick={() => setProtectionBlockedMsg(null)}
            className="text-xs font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-col items-center rounded-3xl border border-stone/15 bg-white p-6 text-center dark:border-dark-border dark:bg-charcoal">
        <div
          className={`flex h-24 w-24 items-center justify-center rounded-full ${
            isRecording ? 'bg-[#BE123C]/15 text-[#BE123C] animate-pulse' : 'bg-off-white text-stone dark:bg-near-black'
          }`}
        >
          <Mic className="h-10 w-10" />
        </div>
        {isRecording && (
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-error-red/10 px-3 py-1 text-[11px] font-bold text-error-red">
            ● RECORDING ACTIVE — Stored locally in private app directory
          </span>
        )}
        <p className="mt-3 font-mono text-3xl font-black tabular-nums text-ink dark:text-off-white">
          {formatSecondsAsClock(seconds)}
        </p>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note (e.g. Route dispute)"
          disabled={isRecording}
          className="mt-4 w-full max-w-sm rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />
        <button
          type="button"
          onClick={() => (isRecording ? void stopRecording() : handleStartClick())}
          className={`mt-4 flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white shadow cursor-pointer ${
            isRecording ? 'bg-ink dark:bg-error-red' : 'bg-[#BE123C]'
          }`}
        >
          {isRecording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {isRecording ? 'Stop & Save Evidence' : 'Start Recording'}
        </button>
      </div>

      {/* Recording History / Evidence Vault */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          Recording History ({recordings.length})
        </h2>

        {recordings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone/25 bg-white p-6 text-center text-xs text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary">
            No recordings saved yet. Recordings are stored privately on your device and never uploaded automatically.
          </div>
        ) : (
          recordings.map((rec) => {
            const isActive = playback.activeRecordingId === rec.id;
            const isPlaying = isActive && playback.status === 'playing';
            const isPaused = isActive && playback.status === 'paused';
            const isMissing = isActive && playback.status === 'file_missing';
            const isError = isActive && playback.status === 'error';
            const isProtected = rec.protectionStatus === 'protected_evidence';
            const totalDur = isActive && playback.durationSeconds > 0 ? playback.durationSeconds : rec.durationSeconds;
            const pos = isActive ? playback.positionSeconds : 0;

            return (
              <div
                key={rec.id}
                className="space-y-2.5 rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-ink dark:text-off-white">{rec.note}</p>
                      {isProtected && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-shakti-purple/15 px-2 py-0.5 text-[10px] font-bold text-shakti-purple">
                          <Lock className="h-3 w-3" />
                          Protected
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-md bg-stone/10 px-2 py-0.5 text-[10px] font-semibold text-stone dark:text-dark-text-secondary">
                        {rec.uploadStatus === 'uploaded' ? (
                          <>
                            <Cloud className="h-3 w-3 text-forest-green" /> Backed up
                          </>
                        ) : (
                          <>
                            <CloudOff className="h-3 w-3" /> Local only
                          </>
                        )}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone dark:text-dark-text-secondary">
                      {formatSecondsAsClock(rec.durationSeconds)} •{' '}
                      {Math.max(1, Math.round(rec.sizeBytes / 1024))} KB •{' '}
                      {formatTimestamp(new Date(rec.createdAt))}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleRecordingProtection(rec.id)}
                      title={isProtected ? 'Unprotect evidence' : 'Protect evidence from deletion'}
                      className={`rounded-xl p-2 cursor-pointer ${
                        isProtected
                          ? 'bg-shakti-purple/15 text-shakti-purple'
                          : 'bg-stone/10 text-stone'
                      }`}
                    >
                      {isProtected ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBackupTargetId(rec.id)}
                      title="Optional Cloud Backup"
                      className="rounded-xl bg-stone/10 p-2 text-ink dark:text-off-white cursor-pointer"
                    >
                      <Cloud className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(rec.id)}
                      title="Delete recording"
                      className="rounded-xl bg-error-red/10 p-2 text-error-red cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Audio Player Controls */}
                <div className="rounded-xl bg-off-white p-2.5 dark:bg-near-black">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      onClick={() => {
                        if (isPlaying) void recordingService.pause();
                        else if (isPaused) void recordingService.resume();
                        else void recordingService.play(rec);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-shakti-purple text-white cursor-pointer"
                    >
                      {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      aria-label="Seek backward 10s"
                      disabled={!isActive}
                      onClick={() => void recordingService.seek(Math.max(0, pos - 10))}
                      className="rounded-lg p-1.5 text-stone disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, totalDur)}
                      value={pos}
                      disabled={!isActive}
                      onChange={(e) => void recordingService.seek(Number(e.target.value))}
                      className="h-1.5 flex-1 accent-shakti-purple"
                    />
                    <button
                      type="button"
                      aria-label="Seek forward 10s"
                      disabled={!isActive}
                      onClick={() => void recordingService.seek(Math.min(totalDur, pos + 10))}
                      className="rounded-lg p-1.5 text-stone disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-[11px] tabular-nums text-stone dark:text-dark-text-secondary">
                      {formatSecondsAsClock(pos)} / {formatSecondsAsClock(totalDur)}
                    </span>
                  </div>
                  {(isMissing || isError) && playback.error && (
                    <p className="mt-1.5 text-[11px] font-medium text-error-red">{playback.error}</p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Consent Modal */}
      {showConsentModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-extrabold text-ink dark:text-off-white">
              Microphone &amp; Recording Consent
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-stone dark:text-dark-text-secondary">
              Surakshak uses your microphone only when you explicitly tap Start Recording. Audio is stored privately on your device, never starts silently, and is never uploaded to the cloud without your separate permission. Please comply with local laws regarding audio recording.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setShowConsentModal(false)}
                className="flex-1 rounded-xl border border-stone/20 py-2.5 text-xs font-semibold text-stone cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={acceptConsent}
                className="flex-1 rounded-xl bg-shakti-purple py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                I Understand &amp; Allow
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-extrabold text-ink dark:text-off-white">Delete Recording?</h3>
            <p className="mt-2 text-xs text-stone dark:text-dark-text-secondary">
              This will permanently remove the audio file and metadata from local storage.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 rounded-xl border border-stone/20 py-2 text-xs font-semibold text-stone cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(deleteConfirmId)}
                className="flex-1 rounded-xl bg-error-red py-2 text-xs font-bold text-white cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Opt-in Cloud Backup Modal */}
      {backupTargetId && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-extrabold text-ink dark:text-off-white">
              Optional Encrypted Cloud Backup
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-stone dark:text-dark-text-secondary">
              You are choosing to back up this specific audio recording to your private Firebase account storage. No public link will be created. Sign in under Cloud Sync to complete upload.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setBackupTargetId(null)}
                className="flex-1 rounded-xl border border-stone/20 py-2 text-xs font-semibold text-stone cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmCloudBackup(backupTargetId)}
                className="flex-1 rounded-xl bg-shakti-purple py-2 text-xs font-bold text-white cursor-pointer"
              >
                Approve Backup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const INCIDENT_STATUS_STYLE: Record<IncidentStatus, string> = {
  draft: 'bg-stone/15 text-stone',
  queued_offline: 'bg-saffron/15 text-saffron',
  submitted: 'bg-shakti-purple/15 text-shakti-purple',
  synced: 'bg-forest-green/15 text-forest-green',
  under_review: 'bg-shakti-purple/15 text-shakti-purple',
  acknowledged: 'bg-forest-green/15 text-forest-green',
  closed: 'bg-stone/20 text-stone',
};

function toDateTimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function sanitizeForCommunityFeed(text: string): string {
  return text
    .replace(/\+?\d[\d\s\-()]{6,}\d/g, '[redacted-number]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .trim();
}

export function IncidentReportScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.womenSafetyUser?.userId ?? 'guest_user');
  const userName = useAuthStore((s) => s.womenSafetyUser?.name ?? 'Community Member');
  const userCity = useAuthStore((s) => s.womenSafetyUser?.city ?? 'India');
  const currentLocation = useLocationStore((s) => s.currentLocation);
  const allReports = useSafetyStore((s) => s.incidentReports);
  const submitIncidentReport = useSafetyStore((s) => s.submitIncidentReport);
  const updateIncidentReport = useSafetyStore((s) => s.updateIncidentReport);
  const deleteIncidentReport = useSafetyStore((s) => s.deleteIncidentReport);
  const createCommunityPost = useSafetyStore((s) => s.createCommunityPost);
  const syncPendingIncidents = useSafetyStore((s) => s.syncPendingIncidents);
  const verifiedRadarUsers = useRadarStore((s) => s.verifiedUsers);

  const [severity, setSeverity] = useState<IncidentSeverity>('medium');
  const [safetyStatus, setSafetyStatus] = useState<SafetyStatus>('unknown');
  const [attachments, setAttachments] = useState<IncidentAttachment[]>([]);
  const [voiceTranscriptions, setVoiceTranscriptions] = useState<VoiceTranscription[]>([]);
  const [sendPhase, setSendPhase] = useState<IncidentSendPhase>('idle');
  const [showSummaryPreview, setShowSummaryPreview] = useState(false);
  const [sendToNearbyRadar, setSendToNearbyRadar] = useState(false);

  const handleMultimediaSelect = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setError(null);
    try {
      const processed: ProcessedAttachment[] = await attachmentService.processFiles(files, {
        transcribeVoiceNotes: false,
      });
      setAttachments((prev) => [...prev, ...processed.map((p) => p.attachment)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unsupported file type or size.');
    }
    e.target.value = '';
  };

  const handleQuickReport = async (): Promise<void> => {
    if (isSubmitting) return;
    setSendPhase('preparing');
    setIsSubmitting(true);
    setError(null);
    const quickTitle =
      title.trim() || `Quick Emergency Report (${t(UNSAFE_CATEGORY_LABEL_KEY[category])})`;
    const quickDesc =
      description.trim() ||
      'Emergency quick incident report triggered. Please check location and respond.';
    setSendPhase('sending');
    const created = submitIncidentReport({
      reportedBy: userId,
      title: quickTitle,
      description: quickDesc,
      category,
      severity: 'critical',
      safetyStatus: 'need_help',
      quickReport: true,
      latitude: currentLocation?.latitude ?? null,
      longitude: currentLocation?.longitude ?? null,
      accuracy: currentLocation?.accuracy ?? null,
      locationLabel: currentLocation
        ? `${currentLocation.latitude.toFixed(4)}, ${currentLocation.longitude.toFixed(4)}`
        : 'GPS unavailable',
      isAnonymous,
      shareWithCommunity: false,
      communityPostId: null,
      incidentAt: Date.now(),
      photos,
      attachments,
      voiceTranscriptions,
      uploadProgress: 50,
    });
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      const syncRes = await syncPendingIncidents(userId);
      setSendPhase(syncRes.synced > 0 ? 'sent_to_server' : 'failed');
    } else {
      setSendPhase('failed');
    }
    setIsSubmitting(false);
    setSubmittedCode(created.incidentCode ?? created.id);
  };

  const ownReports = useMemo(
    () => allReports.filter((r) => r.reportedBy === userId),
    [allReports, userId],
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<UnsafeAreaCategory>('harassment_reported');
  const [incidentAtInput, setIncidentAtInput] = useState(() => toDateTimeLocalValue(Date.now()));
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [shareWithCommunity, setShareWithCommunity] = useState(true);
  const [photos, setPhotos] = useState<IncidentEvidencePhoto[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);

  // Voice-to-text state
  const [isListeningSpeech, setIsListeningSpeech] = useState(false);
  const [speechLang, setSpeechLang] = useState<TranscriptionLanguage>('en');
  const [speechStatusMsg, setSpeechStatusMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | UnsafeAreaCategory>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');

  const [selectedReport, setSelectedReport] = useState<IncidentReport | null>(null);
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const pendingCount = useMemo(
    () => ownReports.filter((r) => r.status === 'queued_offline' || r.status === 'submitted').length,
    [ownReports],
  );

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();
    return ownReports.filter((rep) => {
      if (categoryFilter !== 'all' && rep.category !== categoryFilter) return false;
      const eventMs = rep.incidentAt ?? rep.createdAt;
      if (dateFilter === 'today') {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        if (eventMs < startOfDay.getTime()) return false;
      } else if (dateFilter === '7d' && nowMs - eventMs > 7 * 86_400_000) {
        return false;
      } else if (dateFilter === '30d' && nowMs - eventMs > 30 * 86_400_000) {
        return false;
      }
      if (!q) return true;
      return (
        rep.title.toLowerCase().includes(q) ||
        rep.description.toLowerCase().includes(q) ||
        rep.locationLabel.toLowerCase().includes(q) ||
        (rep.incidentCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [ownReports, searchQuery, categoryFilter, dateFilter]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    if (photos.length + files.length > APP_CONFIG.INCIDENT_MAX_PHOTOS) {
      setError(`You can attach up to ${APP_CONFIG.INCIDENT_MAX_PHOTOS} photos per report.`);
      return;
    }
    const nextPhotos: IncidentEvidencePhoto[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        setError('Only image files (JPEG, PNG, WebP) are supported.');
        return;
      }
      if (file.size > APP_CONFIG.INCIDENT_MAX_PHOTO_SIZE_BYTES) {
        setError('Each photo must be under 2 MB.');
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      nextPhotos.push({
        id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type,
        dataUrl,
      });
    }
    setPhotos((prev) => [...prev, ...nextPhotos]);
    setError(null);
    e.target.value = '';
  };

  const resetForm = (): void => {
    setTitle('');
    setDescription('');
    setCategory('harassment_reported');
    setIncidentAtInput(toDateTimeLocalValue(Date.now()));
    setIsAnonymous(true);
    setPhotos([]);
    setUploadProgress(0);
    setEditingReportId(null);
    setError(null);
  };

  const handleToggleVoiceToText = async (): Promise<void> => {
    if (isListeningSpeech) {
      await transcriptionService.stopListening();
      setIsListeningSpeech(false);
      setSpeechStatusMsg('Transcription stopped. You can edit the text above.');
      return;
    }
    setSpeechStatusMsg('Listening… speak clearly.');
    setIsListeningSpeech(true);
    transcriptionService.setLanguage(speechLang);
    const started = await transcriptionService.startListening({
      onPartialResult: (res) => {
        setSpeechStatusMsg(`Listening (${res.language}): ${res.transcript}`);
      },
      onFinalResult: async (res) => {
        if (!res.transcript) return;
        let finalText = res.transcript;
        // Auto-translate to English if not already English
        if (res.language !== 'en') {
          setSpeechStatusMsg(`Translating from ${res.language} to English…`);
          const translation = await translateToEnglish(res.transcript, res.language);
          if (translation.translated) {
            finalText = translation.translatedText;
          }
        }
        setDescription((prev) => (prev ? `${prev.trim()} ${finalText}` : finalText));
        if (!title.trim()) {
          setTitle(finalText.slice(0, 60));
        }
        setSpeechStatusMsg('Transcript added to description (editable).');
      },
      onError: (msg) => {
        setIsListeningSpeech(false);
        setSpeechStatusMsg(msg);
      },
      onEnd: () => {
        setIsListeningSpeech(false);
      },
    });
    if (!started) {
      setIsListeningSpeech(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (isSubmitting) return;
    if (title.trim().length < APP_CONFIG.INCIDENT_TITLE_MIN_LENGTH) {
      setError(`Title must be at least ${APP_CONFIG.INCIDENT_TITLE_MIN_LENGTH} characters.`);
      return;
    }
    if (description.trim().length < APP_CONFIG.INCIDENT_DESCRIPTION_MIN_LENGTH) {
      setError(
        `Description must be at least ${APP_CONFIG.INCIDENT_DESCRIPTION_MIN_LENGTH} characters.`,
      );
      return;
    }
    const parsedTime = Date.parse(incidentAtInput);
    const incidentAt = Number.isFinite(parsedTime) ? parsedTime : Date.now();

    if (editingReportId) {
      updateIncidentReport(editingReportId, userId, {
        title: title.trim(),
        description: description.trim(),
        category,
        incidentAt,
        isAnonymous,
      });
      resetForm();
      setSubmittedCode('Updated');
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(35);
    const created = submitIncidentReport({
      reportedBy: userId,
      title: title.trim(),
      description: description.trim(),
      category,
      latitude: currentLocation?.latitude ?? null,
      longitude: currentLocation?.longitude ?? null,
      accuracy: currentLocation?.accuracy ?? null,
      locationLabel: currentLocation
        ? `${currentLocation.latitude.toFixed(4)}, ${currentLocation.longitude.toFixed(4)}`
        : 'GPS unavailable',
      isAnonymous,
      shareWithCommunity,
      communityPostId: null,
      incidentAt,
      photos,
      uploadProgress: 50,
    });
    setUploadProgress(70);
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      await syncPendingIncidents(userId);
      if (shareWithCommunity) {
        const refreshed = useSafetyStore
          .getState()
          .incidentReports.find((r) => r.id === created.id);
        const backendConfirmed = refreshed && refreshed.status !== 'queued_offline';
        if (backendConfirmed) {
          const safeTitle = sanitizeForCommunityFeed(title);
          const safeDesc = sanitizeForCommunityFeed(description);
          const formattedContent = `[${t(UNSAFE_CATEGORY_LABEL_KEY[category])}] ${safeTitle}: ${safeDesc}`.slice(
            0,
            APP_CONFIG.COMMUNITY_POST_MAX_LENGTH,
          );
          const remoteRes = await publishConfirmedIncidentToCommunity({
            userId,
            authorName: isAnonymous ? 'Anonymous Member' : userName,
            incidentId: created.id,
            category,
            title: safeTitle,
            content: formattedContent,
            isAnonymous,
            latitude: currentLocation?.latitude ?? null,
            longitude: currentLocation?.longitude ?? null,
            hasMediaAttachment: false, // Never auto-publish private photos/audio without explicit consent
            city: userCity,
            state: userCity,
          });
          const localPost = createCommunityPost(
            isAnonymous ? 'anonymous_member' : userId,
            isAnonymous ? 'Anonymous Member' : userName,
            {
              type: 'incident',
              content: formattedContent,
              isAnonymous,
              city: userCity,
              state: userCity,
            },
          );
          updateIncidentReport(created.id, userId, {
            communityPostId: remoteRes.post?.id ?? localPost.id,
          });
        }
      }
    }
    setUploadProgress(100);
    setIsSubmitting(false);
    resetForm();
    setSubmittedCode(created.incidentCode ?? created.id);
  };

  const handleManualSync = async (): Promise<void> => {
    setIsSyncing(true);
    await syncPendingIncidents(userId);
    setIsSyncing(false);
  };

  return (
    <div className="space-y-5 pb-6">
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
            <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
              {t('home.incidentReport')}
            </h1>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              Private incident documentation, evidence photos & offline sync
            </p>
          </div>
        </div>
        {pendingCount > 0 && (
          <button
            type="button"
            onClick={() => void handleManualSync()}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-shakti-purple px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Sync ({pendingCount})
          </button>
        )}
      </div>

      {submittedCode && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-forest-green/40 bg-forest-green/10 p-4 text-xs font-bold text-forest-green">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            Incident saved ({submittedCode}).{' '}
            {typeof navigator !== 'undefined' && navigator.onLine === false
              ? 'Queued offline for sync.'
              : 'Submitted for sync.'}
          </span>
          <button
            type="button"
            onClick={() => setSubmittedCode(null)}
            className="p-1 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold text-ink dark:text-off-white">
            {editingReportId ? 'Edit Incident Report' : 'New Incident Report'}
          </span>
          <div className="flex items-center gap-2">
            {sendPhase !== 'idle' && (
              <span
                data-testid="incident-send-phase"
                className="rounded-lg bg-shakti-purple/15 px-2.5 py-1 text-[10px] font-bold uppercase text-shakti-purple"
              >
                {sendPhase.replace(/_/g, ' ')}
              </span>
            )}
            {!editingReportId && (
              <button
                type="button"
                data-testid="quick-report-btn"
                disabled={isSubmitting}
                onClick={() => void handleQuickReport()}
                className="inline-flex items-center gap-1 rounded-xl bg-error-red px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <Zap className="h-3.5 w-3.5" />
                {t('incidentReport.tabQuick', 'Quick Report')}
              </button>
            )}
            {editingReportId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-stone hover:underline cursor-pointer"
              >
                {t('ui.cancelEdit')}
              </button>
            )}
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-error-red/10 px-3 py-2 text-xs font-medium text-error-red">
            {error}
          </p>
        )}

        <div>
          <label className="text-xs font-semibold text-stone dark:text-dark-text-secondary">
            Incident Category
          </label>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {UNSAFE_AREA_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  category === cat
                    ? 'border-[#D97706] bg-[#D97706]/10 text-[#D97706]'
                    : 'border-stone/20 text-stone dark:border-dark-border dark:text-dark-text-secondary'
                }`}
              >
                {t(UNSAFE_CATEGORY_LABEL_KEY[cat])}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-stone dark:text-dark-text-secondary">
            Incident Date & Time
          </label>
          <input
            type="datetime-local"
            value={incidentAtInput}
            onChange={(e) => setIncidentAtInput(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Incident summary (min 3 chars)"
          className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <select
                aria-label={t('incidentReport.transcriptionLanguage', 'Transcription Language')}
                value={speechLang}
                onChange={(e) => setSpeechLang(e.target.value as TranscriptionLanguage)}
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value="en">English</option>
                <option value="te">తెలుగు</option>
                <option value="hi">हिन्दी</option>
                <option value="mr">मराठी</option>
              </select>
              <button
                type="button"
                data-testid="voice-to-text-btn"
                onClick={() => void handleToggleVoiceToText()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  isListeningSpeech
                    ? 'bg-error-red text-white'
                    : 'bg-shakti-purple/15 text-shakti-purple'
                }`}
              >
                {isListeningSpeech ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {isListeningSpeech
                  ? t('incidentReport.stopTranscription', 'Stop Transcription')
                  : t('incidentReport.startTranscription', 'Start Transcription')}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value="low">{t('incidentReport.severity.low', 'Low')}</option>
                <option value="medium">{t('incidentReport.severity.medium', 'Medium')}</option>
                <option value="high">{t('incidentReport.severity.high', 'High')}</option>
                <option value="critical">{t('incidentReport.severity.critical', 'Critical')}</option>
              </select>
              <select
                aria-label="Safety Status"
                value={safetyStatus}
                onChange={(e) => setSafetyStatus(e.target.value as SafetyStatus)}
                className="rounded-xl border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              >
                <option value="unknown">{t('incidentReport.safetyStatus.unknown', 'Unknown')}</option>
                <option value="safe">{t('incidentReport.safetyStatus.safe', 'Safe')}</option>
                <option value="in_danger">{t('incidentReport.safetyStatus.in_danger', 'In Danger')}</option>
                <option value="need_help">{t('incidentReport.safetyStatus.need_help', 'Need Help')}</option>
              </select>
            </div>
          </div>
          {speechStatusMsg && (
            <p className="text-[11px] font-medium text-shakti-purple">{speechStatusMsg}</p>
          )}
        </div>

        <textarea
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe what happened, landmarks, or vehicle details (min 10 chars)..."
          className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />

        {!editingReportId && (
          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-stone/30 px-3.5 py-2 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white cursor-pointer">
              <Upload className="h-4 w-4 text-shakti-purple" />
              {t('incidentReport.addAttachment', 'Add attachment')} (Video, Audio, PDF, Docs)
              <input
                type="file"
                data-testid="multimedia-attachment-input"
                accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.csv"
                multiple
                onChange={(e) => void handleMultimediaSelect(e)}
                className="hidden"
              />
            </label>
            {attachments.length > 0 && (
              <div className="space-y-1.5">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-off-white px-3 py-2 text-xs dark:bg-near-black"
                  >
                    <span className="truncate font-medium text-ink dark:text-off-white">
                      {att.name} ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB • {att.type})
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                      className="text-error-red cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {!editingReportId && (
          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-stone/30 px-3.5 py-2 text-xs font-semibold text-ink dark:border-dark-border dark:text-off-white cursor-pointer">
              <Camera className="h-4 w-4 text-shakti-purple" />
              Attach Evidence Photos ({photos.length}/{APP_CONFIG.INCIDENT_MAX_PHOTOS})
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => void handlePhotoSelect(e)}
                className="hidden"
              />
            </label>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {photos.map((p) => (
                  <div key={p.id} className="relative">
                    <img
                      src={p.dataUrl}
                      alt={p.name}
                      className="h-14 w-14 rounded-xl object-cover border border-stone/20"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((item) => item.id !== p.id))}
                      className="absolute -right-1.5 -top-1.5 rounded-full bg-error-red p-0.5 text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {isSubmitting && (
          <div className="space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-stone/15">
              <div
                className="h-full bg-shakti-purple transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-stone">Uploading & encrypting report ({uploadProgress}%)…</p>
          </div>
        )}

        <label className="flex items-center gap-2 text-xs font-medium text-ink dark:text-off-white">
          <input
            type="checkbox"
            checked={isAnonymous}
            onChange={(e) => setIsAnonymous(e.target.checked)}
            className="rounded accent-shakti-purple"
          />
          Submit anonymously (hide my name & phone)
        </label>

        {!editingReportId && (
          <label className="flex items-center gap-2 text-xs font-medium text-ink dark:text-off-white">
            <input
              type="checkbox"
              checked={shareWithCommunity}
              onChange={(e) => setShareWithCommunity(e.target.checked)}
              className="rounded accent-shakti-purple"
            />
            Share with Community Feed (sanitized; personal info is redacted)
          </label>
        )}

        {!editingReportId && (
          <>
            <label className="flex items-center gap-2 text-xs font-medium text-ink dark:text-off-white">
              <input
                type="checkbox"
                checked={sendToNearbyRadar}
                onChange={(e) => setSendToNearbyRadar(e.target.checked)}
                className="rounded accent-shakti-purple"
              />
              Send to verified Nearby Surakshak Users ({verifiedRadarUsers.length})
            </label>
            <button
              type="button"
              onClick={() => setShowSummaryPreview((v) => !v)}
              className="text-xs font-semibold text-shakti-purple underline cursor-pointer"
            >
              {showSummaryPreview
                ? 'Hide Summary Preview'
                : t('incidentReport.previewMessage', 'Preview Message')}
            </button>
            {showSummaryPreview && (
              <pre
                data-testid="incident-summary-preview"
                className="whitespace-pre-wrap rounded-2xl bg-off-white p-3 font-sans text-[11px] leading-relaxed text-ink dark:bg-near-black dark:text-off-white"
              >
                {formatIncidentSummaryMessage({
                  incidentId: 'PREVIEW',
                  reporterName: isAnonymous ? 'Anonymous Member' : userName,
                  category,
                  description: description.trim(),
                  transcriptText: voiceTranscriptions[0]?.transcript ?? null,
                  incidentAt: Date.now(),
                  locationLabel: currentLocation
                    ? `${currentLocation.latitude.toFixed(4)}, ${currentLocation.longitude.toFixed(4)}`
                    : 'GPS unavailable',
                  latitude: currentLocation?.latitude ?? null,
                  longitude: currentLocation?.longitude ?? null,
                  attachments,
                  statusLabel: sendPhase,
                })}
              </pre>
            )}
          </>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D97706] py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-60"
        >
          <FileWarning className="h-4 w-4" />
          {editingReportId ? 'Save Changes' : 'Submit Incident Report'}
        </button>
      </form>

      {/* Search & Filters */}
      {ownReports.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, title, description..."
                className="w-full rounded-xl border border-stone/20 bg-white pl-9 pr-3 py-2 text-xs dark:border-dark-border dark:bg-charcoal dark:text-off-white"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | UnsafeAreaCategory)}
              className="rounded-xl border border-stone/20 bg-white px-2.5 py-2 text-xs dark:border-dark-border dark:bg-charcoal dark:text-off-white"
            >
              <option value="all">{t('common.allCategories')}</option>
              {UNSAFE_AREA_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t(UNSAFE_CATEGORY_LABEL_KEY[cat])}
                </option>
              ))}
            </select>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d' | '30d')}
              className="rounded-xl border border-stone/20 bg-white px-2.5 py-2 text-xs dark:border-dark-border dark:bg-charcoal dark:text-off-white"
            >
              <option value="all">{t('common.allDates')}</option>
              <option value="today">{t('common.today')}</option>
              <option value="7d">{t('common.last7Days')}</option>
              <option value="30d">{t('common.last30Days')}</option>
            </select>
          </div>

          <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
            Your Incident History ({filteredReports.length})
          </h2>

          {filteredReports.map((rep) => {
            const status = rep.status ?? 'submitted';
            return (
              <div
                key={rep.id}
                className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-shakti-purple">
                      {rep.incidentCode ?? rep.id}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${INCIDENT_STATUS_STYLE[status]}`}
                    >
                      {status.replace('_', ' ')}
                    </span>
                  </div>
                  <span className="text-[11px] text-stone dark:text-dark-text-secondary">
                    {formatTimestamp(new Date(rep.incidentAt ?? rep.createdAt))}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-ink dark:text-off-white">{rep.title}</p>
                <p className="mt-1 line-clamp-2 text-xs text-stone dark:text-dark-text-secondary">
                  {rep.description}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-stone dark:text-dark-text-secondary">
                    GPS: {rep.locationLabel} • {rep.isAnonymous ? 'Anonymous' : 'Named'}
                    {rep.photos && rep.photos.length > 0 ? ` • ${rep.photos.length} photo(s)` : ''}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedReport(rep)}
                      className="inline-flex items-center gap-1 rounded-lg bg-stone/10 px-2 py-1 text-[11px] font-semibold text-ink dark:text-off-white cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReportId(rep.id);
                        setTitle(rep.title);
                        setDescription(rep.description);
                        setCategory(rep.category);
                        setIncidentAtInput(toDateTimeLocalValue(rep.incidentAt ?? rep.createdAt));
                        setIsAnonymous(rep.isAnonymous);
                      }}
                      className="rounded-lg bg-stone/10 p-1.5 text-ink dark:text-off-white cursor-pointer"
                      title="Edit"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(rep.id)}
                      className="rounded-lg bg-error-red/10 p-1.5 text-error-red cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Incident Detail Modal */}
      {selectedReport && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-bold text-shakti-purple">
                  {selectedReport.incidentCode ?? selectedReport.id}
                </p>
                <h3 className="mt-1 text-lg font-extrabold text-ink dark:text-off-white">
                  {selectedReport.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="rounded-full p-1 text-stone cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs text-stone dark:text-dark-text-secondary">
              <p>
                <strong className="text-ink dark:text-off-white">Status:</strong>{' '}
                {(selectedReport.status ?? 'submitted').replace('_', ' ')}
              </p>
              <p>
                <strong className="text-ink dark:text-off-white">Category:</strong>{' '}
                {t(UNSAFE_CATEGORY_LABEL_KEY[selectedReport.category])}
              </p>
              <p>
                <strong className="text-ink dark:text-off-white">Incident Time:</strong>{' '}
                {formatTimestamp(new Date(selectedReport.incidentAt ?? selectedReport.createdAt))}
              </p>
              <p>
                <strong className="text-ink dark:text-off-white">GPS:</strong>{' '}
                {selectedReport.locationLabel}
              </p>
              <p className="whitespace-pre-line rounded-xl bg-off-white p-3 text-ink dark:bg-near-black dark:text-off-white">
                {selectedReport.description}
              </p>
              {selectedReport.photos && selectedReport.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2 pt-2">
                  {selectedReport.photos.map((p) => (
                    <img
                      key={p.id}
                      src={p.dataUrl}
                      alt={p.name}
                      className="h-20 w-full rounded-xl object-cover border border-stone/20"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-bold text-ink dark:text-off-white">
              Delete Incident Report?
            </h3>
            <p className="mt-2 text-xs text-stone dark:text-dark-text-secondary">
              This will permanently remove the incident report and any attached evidence from this
              device.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 rounded-xl border border-stone/20 py-2 text-xs font-semibold text-stone cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteIncidentReport(confirmDeleteId, userId);
                  setConfirmDeleteId(null);
                }}
                className="flex-1 rounded-xl bg-error-red py-2 text-xs font-bold text-white cursor-pointer"
              >
                Delete Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const ALERT_TYPE_FILTERS: { type: UnifiedAlertEvent['type']; label: string }[] = [
  { type: 'sos_triggered', label: 'SOS' },
  { type: 'journey_started', label: 'Journey Start' },
  { type: 'journey_arrival', label: 'Arrival' },
  { type: 'journey_escalated', label: 'Journey Escalated' },
  { type: 'journey_safety_event', label: 'Journey Safety' },
  { type: 'stationary_alert', label: 'Stationary' },
  { type: 'unsafe_zone_proximity', label: 'Unsafe Zone' },
  { type: 'sms_handoff', label: 'SMS Handoff' },
  { type: 'radar_emergency', label: 'Radar' },
];

const DELIVERY_STATUS_LABELS: Record<UnifiedAlertEvent['deliveryStatus'], string> = {
  handoff_started: 'Handoff started',
  pending: 'Pending',
  failed: 'Failed',
  confirmed: 'Confirmed',
};

function matchesDayFilter(event: UnifiedAlertEvent, range: 'all' | 'today' | '7d' | '30d'): boolean {
  if (range === 'all') return true;
  const now = Date.now();
  if (range === 'today') {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return event.createdAt >= start.getTime();
  }
  const windowMs = range === '7d' ? 7 * 86_400_000 : 30 * 86_400_000;
  return event.createdAt >= now - windowMs;
}

export function SmsAlertHistoryScreen({ onBack }: ScreenProps): React.JSX.Element {
  const smsHistory = useSafetyStore((s) => s.smsHistory);
  const clearSmsHistory = useSafetyStore((s) => s.clearSmsHistory);
  const alertEvents = useAlertHistoryStore((s) => s.events);
  const clearAlertHistory = useAlertHistoryStore((s) => s.clearHistory);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<UnifiedAlertEvent['type'] | 'all'>('all');
  const [dateRange, setDateRange] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    let result = alertEvents;
    if (typeFilter !== 'all') {
      result = filterAlertEvents(result, { types: [typeFilter] });
    }
    result = result.filter((e) => matchesDayFilter(e, dateRange));
    return filterAlertEvents(result, { search });
  }, [alertEvents, typeFilter, dateRange, search]);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-ink dark:text-off-white">Alert History</h1>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              {filtered.length} of {alertEvents.length} unified safety events
            </p>
          </div>
        </div>
        {alertEvents.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="text-xs font-semibold text-error-red hover:underline cursor-pointer"
          >
            Clear All
          </button>
        )}
      </div>

      {confirmClear && (
        <div className="rounded-2xl border border-error-red/30 bg-error-red/5 p-4">
          <p className="text-xs font-semibold text-ink dark:text-off-white">
            Delete the entire alert history? This cannot be undone.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                clearAlertHistory();
                clearSmsHistory();
                setConfirmClear(false);
              }}
              className="rounded-lg bg-error-red px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              Yes, clear everything
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="rounded-lg border border-stone/20 px-3 py-1.5 text-xs font-semibold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Search + filters */}
      <div className="space-y-2.5 rounded-3xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search events, places, IDs…"
          aria-label="Search alert history"
          className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
              typeFilter === 'all'
                ? 'bg-shakti-purple text-white'
                : 'border border-stone/20 text-stone dark:border-dark-border dark:text-dark-text-secondary'
            }`}
          >
            All
          </button>
          {ALERT_TYPE_FILTERS.map((f) => (
            <button
              key={f.type}
              type="button"
              onClick={() => setTypeFilter(f.type)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                typeFilter === f.type
                  ? 'bg-shakti-purple text-white'
                  : 'border border-stone/20 text-stone dark:border-dark-border dark:text-dark-text-secondary'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {(['all', 'today', '7d', '30d'] as const).map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setDateRange(range)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                dateRange === range
                  ? 'bg-shakti-purple text-white'
                  : 'border border-stone/20 text-stone dark:border-dark-border dark:text-dark-text-secondary'
              }`}
            >
              {range === 'all' ? 'Any date' : range === 'today' ? 'Today' : range === '7d' ? 'Last 7 days' : 'Last 30 days'}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone/25 bg-white p-8 text-center text-sm text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary">
          No alert events recorded yet. SOS triggers, journey events, stationary alerts, unsafe-zone
          proximity warnings, SMS handoffs and radar emergencies will appear here.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((event) => {
            const smsRecord = smsHistory.find(
              (sms) => sms.timestamp <= event.createdAt && sms.timestamp >= event.createdAt - 60_000,
            );
            const isDetailOpen = detailId === event.id;
            return (
              <div
                key={event.id}
                className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
              >
                <button
                  type="button"
                  onClick={() => setDetailId(isDetailOpen ? null : event.id)}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                        event.deliveryStatus === 'failed'
                          ? 'bg-error-red/10 text-error-red'
                          : 'bg-shakti-purple/10 text-shakti-purple'
                      }`}
                    >
                      {event.type.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs text-stone dark:text-dark-text-secondary">
                      {formatTimestamp(new Date(event.createdAt))}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-bold text-ink dark:text-off-white">{event.title}</p>
                  <p className="mt-0.5 text-xs text-stone dark:text-dark-text-secondary">
                    {event.description}
                  </p>
                </button>
                {isDetailOpen && (
                  <div className="mt-3 space-y-1.5 border-t border-stone/10 pt-3 text-[11px] text-stone dark:border-dark-border dark:text-dark-text-secondary">
                    <p>
                      <span className="font-bold">Status:</span>{' '}
                      {DELIVERY_STATUS_LABELS[event.deliveryStatus]}
                    </p>
                    {event.relatedId && (
                      <p>
                        <span className="font-bold">Related ID:</span> {event.relatedId}
                      </p>
                    )}
                    {event.contactsSummary && (
                      <p>
                        <span className="font-bold">Contacts:</span> {event.contactsSummary}
                      </p>
                    )}
                    {event.location && (
                      <p>
                        <span className="font-bold">Location:</span>{' '}
                        {event.location.locationUrl ??
                          `${event.location.latitude.toFixed(5)}, ${event.location.longitude.toFixed(5)}`}
                      </p>
                    )}
                    <p>
                      <span className="font-bold">Event ID:</span> {event.id}
                    </p>
                    {smsRecord?.messagePreview && (
                      <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-off-white p-2 font-mono text-[10px] text-ink dark:bg-near-black dark:text-off-white">
                        {smsRecord.messagePreview}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
