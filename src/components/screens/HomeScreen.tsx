import {
  AlertCircle,
  BellRing,
  Calculator,
  CheckCircle2,
  FileWarning,
  History,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  Navigation,
  Phone,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Timer,
  Users,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SOSButton } from '@/components/features/sos/SOSButton';
import { ACTION_COLORS } from '@/constants/colors';
import { PREDEFINED_EMERGENCY_NUMBERS, PRIMARY_EMERGENCY_NUMBER } from '@/constants/emergency-numbers';
import type { AppRoute } from '@/constants/routes';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSOSStore } from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';
import type { SOSActivationGesture } from '@/types/emergency.types';
import { formatEta, formatTimestamp } from '@/utils/date.utils';
import { placeCall } from '@/utils/phone.utils';
import { openSmsComposer } from '@/utils/sms.utils';

interface HomeScreenProps {
  tapCount: number;
  onSosTap: () => void;
  onSosInstant: () => void;
  onSosLongPress?: () => void;
  onRetryLastSos?: () => void;
  onOpenFakeCall: () => void;
  onToggleSiren: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenDisguise: () => void;
  onOpenAuth: () => void;
}

export function HomeScreen({
  tapCount,
  onSosTap,
  onSosInstant,
  onSosLongPress,
  onRetryLastSos,
  onOpenFakeCall,
  onToggleSiren,
  onNavigate,
  onOpenDisguise,
  onOpenAuth,
}: HomeScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const isGuest = useAuthStore((s) => s.isGuest);
  const userContacts = useUserStore((s) => s.emergencyContacts).filter((c) => !c.isPredefined);
  const isSirenActive = useSOSStore((s) => s.isSirenActive);
  const isSosActive = useSOSStore((s) => s.isActive);
  const lastOutcome = useSOSStore((s) => s.lastOutcome);
  const setLastOutcome = useSOSStore((s) => s.setLastOutcome);
  const activationGesture = useSOSStore((s) => s.activationGesture);
  const setActivationGesture = useSOSStore((s) => s.setActivationGesture);
  const cooldownUntil = useSOSStore((s) => s.cooldownUntil);
  const sosEvents = useSOSStore((s) => s.sosEvents);

  const isLiveLocationActive = useLocationStore((s) => s.isLiveLocationActive);
  const isSafeJourneyActive = useLocationStore((s) => s.isSafeJourneyActive);
  const safeJourneyDestination = useLocationStore((s) => s.safeJourneyDestination);
  const gpsStatus = useLocationStore((s) => s.gpsStatus);
  const requestNearbyHelp = useLocationStore((s) => s.requestNearbyHelp);

  const checkInActive = useSafetyStore((s) => s.checkInActive);
  const nextCheckInAt = useSafetyStore((s) => s.nextCheckInAt);
  const completeSafeCheckIn = useSafetyStore((s) => s.completeSafeCheckIn);

  const [trackingModalOpen, setTrackingModalOpen] = useState(false);
  const [guestPromptOpen, setGuestPromptOpen] = useState(false);
  const [sosHistoryOpen, setSosHistoryOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const handleOnline = (): void => setIsOnline(true);
    const handleOffline = (): void => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!cooldownUntil || cooldownUntil <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const isCooldownLocked = Boolean(cooldownUntil && now < cooldownUntil);

  const handleProtectedAction = (fn: () => void): void => {
    if (isGuest) {
      setGuestPromptOpen(true);
      return;
    }
    fn();
  };

  const quickActions = [
    {
      key: 'contacts',
      label: t('home.emergencyContacts'),
      icon: Users,
      color: ACTION_COLORS.CONTACTS,
      locked: isGuest,
      badge: !isGuest && userContacts.length === 0 ? t('home.addContactsWarning') : undefined,
      onClick: () => handleProtectedAction(() => onNavigate('emergency-contacts')),
    },
    {
      key: 'tracking',
      label: t('home.trackingAndJourneys'),
      icon: Navigation,
      color: ACTION_COLORS.TRACKING,
      locked: isGuest,
      active: isLiveLocationActive || isSafeJourneyActive,
      subtitle:
        isLiveLocationActive && isSafeJourneyActive
          ? t('home.trackingActiveBoth')
          : isSafeJourneyActive
            ? t('home.trackingActiveJourney')
            : isLiveLocationActive
              ? t('home.trackingActiveLocation')
              : undefined,
      onClick: () => handleProtectedAction(() => setTrackingModalOpen(true)),
    },
    {
      key: 'fake-call',
      label: t('home.fakeCall'),
      icon: Phone,
      color: ACTION_COLORS.FAKE_CALL,
      locked: false,
      onClick: onOpenFakeCall,
    },
    {
      key: 'siren',
      label: t('home.siren'),
      icon: Volume2,
      color: ACTION_COLORS.SIREN,
      locked: false,
      active: isSirenActive,
      subtitle: isSirenActive ? t('home.sirenOn') : undefined,
      onClick: onToggleSiren,
    },
    {
      key: 'nearby-help',
      label: t('home.nearbyHelp'),
      icon: MapPin,
      color: ACTION_COLORS.NEARBY_HELP,
      locked: false,
      onClick: () => {
        requestNearbyHelp();
        onNavigate('nearby-help');
      },
    },
    {
      key: 'recording',
      label: t('home.silentRecording'),
      icon: Mic,
      color: ACTION_COLORS.SILENT_RECORDING,
      locked: isGuest,
      onClick: () => handleProtectedAction(() => onNavigate('silent-recording')),
    },
    {
      key: 'checkin',
      label: t('home.safeCheckin'),
      icon: Timer,
      color: ACTION_COLORS.SAFE_CHECKIN,
      locked: isGuest,
      active: checkInActive,
      subtitle: checkInActive ? t('home.checkinActiveSubtitle') : undefined,
      onClick: () => handleProtectedAction(() => onNavigate('safe-checkin')),
    },
    {
      key: 'incident',
      label: t('home.incidentReport'),
      icon: FileWarning,
      color: ACTION_COLORS.INCIDENT_REPORT,
      locked: isGuest,
      onClick: () => handleProtectedAction(() => onNavigate('incident-report')),
    },
  ];

  const tapInstruction =
    tapCount === 1
      ? t('home.sosTap1')
      : tapCount === 2
        ? t('home.sosTap2')
        : t('home.sosInstruction');

  return (
    <div className="space-y-5 pb-6">
      {/* Header + Disguise Shortcut */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="./surakshak-logo.png"
            alt="Surakshak"
            className="h-9 w-9 shrink-0 object-contain"
          />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink dark:text-off-white">
              {t('home.title')}
            </h1>
            <p className="text-xs font-medium text-stone dark:text-dark-text-secondary">
              {t('home.tagline')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenDisguise}
          title={t('home.disguiseModeShortcut')}
          className="flex items-center gap-1.5 rounded-xl border border-stone/20 bg-white px-3 py-2 text-xs font-semibold text-ink shadow-xs transition hover:border-shakti-purple dark:border-dark-border dark:bg-charcoal dark:text-off-white cursor-pointer"
        >
          <Calculator className="h-4 w-4 text-shakti-purple" />
          <span className="hidden sm:inline">{t('common.calculator')}</span>
        </button>
      </div>

      {/* Network & Permission Status Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            isOnline
              ? 'bg-forest-green/10 text-forest-green'
              : 'bg-error-red/10 text-error-red'
          }`}
        >
          {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {isOnline ? 'Online' : 'Offline'}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            gpsStatus === 'active'
              ? 'bg-forest-green/10 text-forest-green'
              : gpsStatus === 'permission_denied' || gpsStatus === 'disabled'
                ? 'bg-error-red/10 text-error-red'
                : 'bg-saffron/15 text-saffron'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" />
          GPS: {gpsStatus.replace('_', ' ')}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            isSosActive
              ? 'bg-error-red text-white'
              : isCooldownLocked
                ? 'bg-saffron/15 text-saffron'
                : 'bg-stone/10 text-stone dark:text-dark-text-secondary'
          }`}
        >
          {isSosActive ? 'SOS ACTIVE' : isCooldownLocked ? 'SOS Cooldown' : 'SOS Ready'}
        </span>
      </div>

      {/* Shield Status Card */}
      <div
        className={`rounded-2xl border p-4 shadow-xs ${
          isGuest
            ? 'border-saffron/40 bg-saffron/10'
            : userContacts.length === 0
              ? 'border-saffron/40 bg-saffron/10'
              : 'border-forest-green/30 bg-forest-green/10'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                isGuest || userContacts.length === 0
                  ? 'bg-saffron/20 text-saffron'
                  : 'bg-forest-green/20 text-forest-green'
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-ink dark:text-off-white">
                {t('home.shieldActive')}
              </p>
              <p className="text-xs text-stone dark:text-dark-text-secondary">
                {isGuest
                  ? t('home.shieldWarningGuest')
                  : userContacts.length === 0
                    ? t('home.shieldWarningNoContacts')
                    : t('home.shieldSubtitle', { count: userContacts.length })}
              </p>
            </div>
          </div>
          {!isGuest && userContacts.length === 0 && (
            <button
              type="button"
              onClick={() => onNavigate('emergency-contacts')}
              className="rounded-lg bg-shakti-purple px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              {t('home.setupContacts')}
            </button>
          )}
        </div>
      </div>

      {/* Last SOS Outcome Banner */}
      {lastOutcome && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-2xl border border-primary-red/40 bg-primary-red/10 p-4"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-primary-red" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-ink dark:text-off-white">
                  {t('home.sosResultTitle')}
                </p>
                {(lastOutcome.smsState || lastOutcome.smsStatus) && (
                  <span className="rounded-md bg-primary-red/15 px-2 py-0.5 text-[10px] font-bold uppercase text-primary-red">
                    SMS: {(lastOutcome.smsState ?? lastOutcome.smsStatus ?? '').replace(/_/g, ' ')}
                  </span>
                )}
                {(lastOutcome.callState || lastOutcome.dialerStatus) && (
                  <span className="rounded-md bg-shakti-purple/15 px-2 py-0.5 text-[10px] font-bold uppercase text-shakti-purple">
                    Call: {(lastOutcome.callState ?? lastOutcome.dialerStatus ?? '').replace(/_/g, ' ')}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-stone dark:text-dark-text-secondary">
                {lastOutcome.error === 'no_contacts'
                  ? t('home.sosResultNoContacts')
                  : lastOutcome.error === 'duplicate_blocked'
                    ? 'Duplicate SOS trigger prevented during cooldown.'
                    : lastOutcome.smsMode === 'direct_sms'
                      ? 'Direct Android SMS dispatched via SmsManager. Delivery status updates below when carrier confirms.'
                      : 'Browser/Android SMS handoff opens a message draft in your messaging app. It does not auto-send or confirm carrier delivery.'}
              </p>
              {lastOutcome.dialerWarning && (
                <p className="mt-1 rounded-lg bg-saffron/15 px-2.5 py-1.5 text-[11px] font-medium text-saffron">
                  {lastOutcome.dialerWarning}
                </p>
              )}
              {lastOutcome.message && (
                <p className="mt-1.5 whitespace-pre-line rounded-lg bg-white/70 p-2 font-mono text-[11px] text-ink dark:bg-black/30 dark:text-off-white">
                  {lastOutcome.message}
                </p>
              )}
              {lastOutcome.recipientResults && lastOutcome.recipientResults.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5" data-testid="sos-recipient-statuses">
                  {lastOutcome.recipientResults.map((r) => (
                    <span
                      key={r.phone}
                      className="rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-ink dark:bg-black/40 dark:text-off-white"
                    >
                      {r.name}: {r.status.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-2.5 flex flex-wrap gap-2">
                {userContacts.length > 0 && lastOutcome.message && (
                  <button
                    type="button"
                    onClick={() =>
                      openSmsComposer(
                        userContacts.map((c) => c.phone),
                        lastOutcome.message ?? '',
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-shakti-purple px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {t('common.openSmsDraft')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void placeCall(lastOutcome.primaryContactPhone || PRIMARY_EMERGENCY_NUMBER)
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-primary-red px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  Call {lastOutcome.primaryContactName || PRIMARY_EMERGENCY_NUMBER}
                </button>
                {onRetryLastSos && lastOutcome.error !== 'no_contacts' && (
                  <button
                    type="button"
                    onClick={onRetryLastSos}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone/30 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-ink dark:bg-charcoal dark:text-off-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t('common.retrySync')}
                  </button>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastOutcome(null)}
            aria-label={t('common.close')}
            className="rounded-full p-1 text-stone hover:bg-black/5 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Active Journey / Live Location Banner */}
      {(isSafeJourneyActive || isLiveLocationActive) && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-shakti-purple/35 bg-shakti-purple/10 p-3.5">
          <div className="flex items-center gap-2.5">
            <Navigation className="h-5 w-5 text-shakti-purple animate-pulse" />
            <div>
              <p className="text-sm font-bold text-ink dark:text-off-white">
                {isSafeJourneyActive
                  ? `${t('home.activeJourneyBannerTitle')}${safeJourneyDestination ? ` → ${safeJourneyDestination}` : ''}`
                  : t('home.activeLocationBannerTitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(isSafeJourneyActive ? 'safe-journey' : 'live-location')}
            className="rounded-lg bg-shakti-purple px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            {t('home.manageTracking')}
          </button>
        </div>
      )}

      {/* SOS Hero Area */}
      <div className="flex flex-col items-center rounded-3xl border border-stone/10 bg-white py-7 px-4 shadow-xs dark:border-dark-border dark:bg-charcoal">
        <SOSButton
          tapCount={tapCount}
          onTap={onSosTap}
          onInstantTrigger={onSosInstant}
          onLongPressTrigger={onSosLongPress}
          isActive={isSosActive}
          isLocked={isCooldownLocked}
          gesture={activationGesture}
        />
        <p className="mt-3 text-xs font-medium text-stone dark:text-dark-text-secondary">
          {activationGesture === 'long_press'
            ? 'Press and hold SOS for 1.2 seconds to activate'
            : activationGesture === 'instant'
              ? 'Single tap activates SOS countdown immediately'
              : tapInstruction}
        </p>

        {/* Configurable Activation Gesture */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
          {(
            [
              { id: 'triple_tap', label: '3× Tap' },
              { id: 'long_press', label: 'Hold 1.2s' },
              { id: 'instant', label: '1× Instant' },
            ] as Array<{ id: SOSActivationGesture; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setActivationGesture(opt.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                activationGesture === opt.id
                  ? 'bg-shakti-purple text-white'
                  : 'bg-off-white text-stone hover:text-ink dark:bg-near-black dark:text-dark-text-secondary'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {sosEvents.length > 0 && (
          <button
            type="button"
            onClick={() => setSosHistoryOpen((v) => !v)}
            className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-shakti-purple hover:underline cursor-pointer"
          >
            <History className="h-3.5 w-3.5" />
            {sosHistoryOpen ? 'Hide SOS Event History' : `SOS Event History (${sosEvents.length})`}
          </button>
        )}

        {sosHistoryOpen && sosEvents.length > 0 && (
          <div className="mt-3 w-full space-y-2 border-t border-stone/10 pt-3 dark:border-dark-border">
            {sosEvents.slice(0, 5).map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between rounded-xl bg-off-white px-3 py-2 text-[11px] dark:bg-near-black"
              >
                <div>
                  <p className="font-bold text-ink dark:text-off-white">
                    {ev.status.toUpperCase()} • {ev.triggerMethod.replace('_', ' ')}
                  </p>
                  <p className="text-stone dark:text-dark-text-secondary">
                    {formatTimestamp(new Date(ev.timestamp))} • SMS: {ev.smsStatus.replace('_', ' ')}
                  </p>
                </div>
                <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] text-stone dark:bg-charcoal">
                  {ev.serverSynced ? 'Synced' : 'Local'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Guest Banner */}
      {isGuest && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-shakti-purple/30 bg-shakti-purple/10 p-4">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 text-shakti-purple" />
            <p className="text-xs font-medium text-ink dark:text-off-white">
              {t('auth.guestWarning')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="shrink-0 rounded-xl bg-shakti-purple px-3 py-2 text-xs font-bold text-white cursor-pointer"
          >
            {t('common.signIn')}
          </button>
        </div>
      )}

      {/* Quick Action 8-Tile Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.key}
              type="button"
              onClick={action.onClick}
              className={`relative flex flex-col items-start rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${
                action.active
                  ? 'border-shakti-purple bg-shakti-purple/5 dark:bg-shakti-purple/15'
                  : 'border-stone/15 bg-white dark:border-dark-border dark:bg-charcoal'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
                  style={{ backgroundColor: action.color }}
                >
                  <Icon className="h-5 w-5" />
                </span>
                {action.locked && <Lock className="h-3.5 w-3.5 text-stone" />}
                {action.badge && (
                  <span className="rounded-md bg-saffron/15 px-1.5 py-0.5 text-[10px] font-bold text-saffron">
                    {action.badge}
                  </span>
                )}
              </div>
              <span className="mt-3 text-sm font-semibold text-ink dark:text-off-white">
                {action.label}
              </span>
              {action.subtitle && (
                <span className="mt-0.5 text-[11px] font-medium text-shakti-purple">
                  {action.subtitle}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Check-In Card */}
      {checkInActive && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-forest-green bg-white p-3.5 dark:bg-charcoal">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-forest-green" />
            <span className="text-xs font-medium text-ink dark:text-off-white">
              {t('home.checkinActive', {
                time: nextCheckInAt
                  ? formatEta(Math.max(0, Math.ceil((nextCheckInAt - Date.now()) / 60_000)))
                  : '',
              })}
            </span>
          </div>
          <button
            type="button"
            onClick={completeSafeCheckIn}
            className="rounded-lg bg-forest-green px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            {t('safeCheckin.checkInNow')}
          </button>
        </div>
      )}

      {/* Emergency Helplines Grid */}
      <div className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink dark:text-off-white">
            {t('home.quickDial')}
          </h2>
          <span className="text-[11px] font-medium text-stone dark:text-dark-text-secondary">
            {t('ui.indiaOfficialHelplines')}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {PREDEFINED_EMERGENCY_NUMBERS.map((helpline) => (
            <button
              key={helpline.id}
              type="button"
              onClick={() => void placeCall(helpline.phone)}
              aria-label={t('home.callHelplineLabel', {
                name: helpline.name,
                phone: helpline.phone,
              })}
              className="flex items-center justify-between rounded-xl border border-stone/15 bg-off-white px-3 py-2.5 text-left transition hover:border-primary-red/40 hover:bg-primary-red/5 dark:border-dark-border dark:bg-near-black cursor-pointer"
            >
              <div className="min-w-0 pr-1">
                <p className="truncate text-xs font-semibold text-ink dark:text-off-white">
                  {helpline.name}
                </p>
                <p className="text-sm font-extrabold text-primary-red tabular-nums">
                  {helpline.phone}
                </p>
              </div>
              <PhoneCall className="h-4 w-4 shrink-0 text-primary-red" />
            </button>
          ))}
        </div>
      </div>

      {/* Live Tracking & Journeys Bottom Sheet */}
      {trackingModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl dark:bg-charcoal">
            <h3 className="text-lg font-bold text-ink dark:text-off-white">
              {t('home.trackingModalTitle')}
            </h3>
            <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
              {t('home.trackingModalSubtitle')}
            </p>

            <div className="mt-4 space-y-3">
              <button
                type="button"
                onClick={() => {
                  setTrackingModalOpen(false);
                  onNavigate('safe-journey');
                }}
                className="w-full rounded-2xl border border-stone/20 bg-off-white p-4 text-left transition hover:border-shakti-purple dark:border-dark-border dark:bg-near-black cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink dark:text-off-white">
                    {t('home.pointToPointJourneyTitle')}
                  </span>
                  {isSafeJourneyActive && (
                    <span className="rounded-full bg-forest-green/15 px-2 py-0.5 text-[11px] font-bold text-forest-green">
                      {t('home.activeStatus')}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                  {t('home.pointToPointJourneyDesc')}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTrackingModalOpen(false);
                  onNavigate('live-location');
                }}
                className="w-full rounded-2xl border border-stone/20 bg-off-white p-4 text-left transition hover:border-shakti-purple dark:border-dark-border dark:bg-near-black cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink dark:text-off-white">
                    {t('home.continuousLiveLocationTitle')}
                  </span>
                  {isLiveLocationActive && (
                    <span className="rounded-full bg-forest-green/15 px-2 py-0.5 text-[11px] font-bold text-forest-green">
                      {t('home.activeStatus')}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                  {t('home.continuousLiveLocationDesc')}
                </p>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTrackingModalOpen(false)}
              className="mt-4 w-full rounded-xl py-2.5 text-sm font-semibold text-stone hover:bg-off-white dark:text-dark-text-secondary dark:hover:bg-dark-border cursor-pointer"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {/* Guest Feature Locked Prompt */}
      {guestPromptOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
            <h3 className="text-lg font-bold text-ink dark:text-off-white">
              {t('home.guestFeatureLockedTitle')}
            </h3>
            <p className="mt-2 text-sm text-stone dark:text-dark-text-secondary">
              {t('home.guestFeatureLockedBody')}
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setGuestPromptOpen(false)}
                className="flex-1 rounded-xl border border-stone/20 py-2.5 text-sm font-semibold text-stone cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setGuestPromptOpen(false);
                  onOpenAuth();
                }}
                className="flex-1 rounded-xl bg-shakti-purple py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                {t('common.signIn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
