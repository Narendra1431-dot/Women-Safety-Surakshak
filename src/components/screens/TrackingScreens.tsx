import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  Navigation,
  RefreshCw,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  APP_CONFIG,
  LIVE_LOCATION_DURATION_OPTIONS_HOURS,
  SAFE_JOURNEY_ETA_PRESETS_MINUTES,
} from '@/constants/config';
import { requestFreshLocation, shareLocationText, watchLiveLocation } from '@/services/location.service';
import { useAlertHistoryStore } from '@/stores/alert-history.store';
import { useAuthStore } from '@/stores/auth.store';
import { useAutomationStore } from '@/stores/automation.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useUserStore } from '@/stores/user.store';
import { formatClockTime, formatCountdown, formatEta, formatTimestamp } from '@/utils/date.utils';
import { getLocationUrl } from '@/utils/location.utils';
import {
  buildLiveLocationMessage,
  buildSafeJourneyArrivedMessage,
  buildSafeJourneyCancelledMessage,
  buildSafeJourneyEtaExtendedMessage,
  buildSafeJourneyStartMessage,
} from '@/utils/sms.utils';
import {
  buildTrackingUrl,
  generateShareToken,
  selectTrackingProfile,
} from '@/utils/tracking.utils';

interface ScreenProps {
  onBack: () => void;
}

export function LiveLocationScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.womenSafetyUser);
  const contacts = useUserStore((s) => s.emergencyContacts).filter((c) => !c.isPredefined);
  const currentLocation = useLocationStore((s) => s.currentLocation);
  const locationSource = useLocationStore((s) => s.locationSource);
  const gpsStatus = useLocationStore((s) => s.gpsStatus);
  const gpsError = useLocationStore((s) => s.gpsError);
  const setCurrentLocation = useLocationStore((s) => s.setCurrentLocation);
  const setGpsStatus = useLocationStore((s) => s.setGpsStatus);
  const isLive = useLocationStore((s) => s.isLiveLocationActive);
  const expiresAt = useLocationStore((s) => s.liveLocationExpiresAt);
  const shareUrl = useLocationStore((s) => s.liveLocationShareUrl);
  const setLiveLocationActive = useLocationStore((s) => s.setLiveLocationActive);
  const setLiveTrackingStatus = useLocationStore((s) => s.setLiveTrackingStatus);
  const logSmsAlert = useSafetyStore((s) => s.logSmsAlert);

  const [hours, setHours] = useState<number>(APP_CONFIG.LIVE_LOCATION_DEFAULT_HOURS);
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Ensure continuous GPS watch runs while live sharing is active
  useEffect(() => {
    if (!isLive) return;
    const stopWatch = watchLiveLocation(
      (loc, source) => {
        setCurrentLocation(loc, source);
      },
      (status, error) => {
        setGpsStatus(status, error);
      },
    );
    return () => stopWatch();
  }, [isLive, setCurrentLocation, setGpsStatus]);

  const remainingSeconds = expiresAt ? Math.max(0, Math.floor((expiresAt - now) / 1000)) : 0;
  const isStale = currentLocation ? now - currentLocation.timestamp > 120_000 : false;
  const mapsUrl = currentLocation
    ? `https://www.google.com/maps/search/?api=1&query=${currentLocation.latitude},${currentLocation.longitude}`
    : null;

  const formattedLocationBlock = currentLocation
    ? [
        `Latitude: ${currentLocation.latitude.toFixed(6)}`,
        `Longitude: ${currentLocation.longitude.toFixed(6)}`,
        `Accuracy: ${currentLocation.accuracy !== undefined ? `${Math.round(currentLocation.accuracy)} m` : 'Unavailable'}`,
        `Updated: ${formatTimestamp(new Date(currentLocation.timestamp))}`,
        `Map: ${mapsUrl}`,
      ].join('\n')
    : null;

  const handleRefreshGps = async (): Promise<void> => {
    setIsRefreshing(true);
    const res = await requestFreshLocation();
    if (res.location) {
      setCurrentLocation(res.location, res.source);
    } else {
      setGpsStatus(res.status, res.error);
    }
    setIsRefreshing(false);
  };

  const startSharing = async (): Promise<void> => {
    if (!consentChecked) {
      setConsentError('Please confirm consent before sharing your GPS coordinates.');
      return;
    }
    setConsentError(null);
    let activeLoc = currentLocation;
    if (!activeLoc) {
      const res = await requestFreshLocation();
      if (res.location) {
        setCurrentLocation(res.location, res.source);
        activeLoc = res.location;
      } else {
        setGpsStatus(res.status, res.error);
      }
    }
    const url = activeLoc
      ? `https://www.google.com/maps/search/?api=1&query=${activeLoc.latitude},${activeLoc.longitude}`
      : (await generateShareToken(),
        getLocationUrl(0, 0));
    if (!activeLoc) {
      setConsentError('GPS coordinates unavailable. Enable Location services and retry.');
      return;
    }
    const exp = Date.now() + hours * 3_600_000;
    const trackingProfile = selectTrackingProfile({
      speedMps: undefined,
      batteryLevel: undefined,
      isCharging: false,
      stationarySinceMs: null,
      nowMs: Date.now(),
    });
    setLiveLocationActive(true, `live_${Date.now()}`, exp, url);
    setLiveTrackingStatus(trackingProfile, null);

    const msg = buildLiveLocationMessage(
      profile?.name || 'SURAKSHAK User',
      url,
      formatClockTime(new Date(exp)),
      profile?.language ?? 'en',
    );
    logSmsAlert(
      'live_location',
      contacts.map((c) => c.name),
      [],
      url,
      msg,
    );
  };

  const stopSharing = (): void => {
    setLiveLocationActive(false);
  };

  const handleCopy = (): void => {
    const text = formattedLocationBlock ?? shareUrl;
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeShare = async (): Promise<void> => {
    if (!formattedLocationBlock) return;
    await shareLocationText('Surakshak Live Location', formattedLocationBlock);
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
              {t('home.liveLocation')}
            </h1>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              Real-time GPS coordinates, accuracy & Google Maps link
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleRefreshGps()}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1 rounded-xl border border-stone/20 bg-white px-2.5 py-2 text-xs font-semibold dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Live / Last-Known / Stale GPS Telemetry Card */}
      <div className="rounded-2xl border border-stone/15 bg-white p-4 text-xs dark:border-dark-border dark:bg-charcoal">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-ink dark:text-off-white">{t('ui.currentDeviceGps')}</span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
              !currentLocation
                ? 'bg-error-red/15 text-error-red'
                : isStale
                  ? 'bg-saffron/20 text-saffron'
                  : locationSource === 'last_known'
                    ? 'bg-saffron/15 text-saffron'
                    : 'bg-forest-green/15 text-forest-green'
            }`}
          >
            {!currentLocation
              ? gpsStatus.replace('_', ' ')
              : isStale
                ? 'Stale (>2m)'
                : locationSource === 'last_known'
                  ? 'Last Known'
                  : 'Live GPS'}
          </span>
        </div>

        {currentLocation ? (
          <div className="mt-2.5 space-y-1 font-mono text-[11px] text-ink dark:text-off-white">
            <p>Latitude: {currentLocation.latitude.toFixed(6)}</p>
            <p>Longitude: {currentLocation.longitude.toFixed(6)}</p>
            <p>
              Accuracy:{' '}
              {currentLocation.accuracy !== undefined
                ? `${Math.round(currentLocation.accuracy)} meters`
                : 'Unknown'}
            </p>
            <p>Updated: {formatTimestamp(new Date(currentLocation.timestamp))}</p>
            <p className="break-all text-shakti-purple">Map: {mapsUrl}</p>
          </div>
        ) : (
          <p className="mt-2 text-xs text-error-red">
            {gpsError || `GPS status: ${gpsStatus.replace('_', ' ')}`}
          </p>
        )}
      </div>

      {isLive ? (
        <div className="space-y-4 rounded-3xl border border-shakti-purple/35 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-charcoal">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 rounded-full bg-forest-green/15 px-3 py-1 text-xs font-bold text-forest-green">
              <span className="h-2 w-2 rounded-full bg-forest-green animate-ping" />
              {t('ui.liveSharingActive')}
            </span>
            <span className="font-mono text-lg font-extrabold text-shakti-purple tabular-nums">
              {formatCountdown(remainingSeconds)}
            </span>
          </div>

          <div className="rounded-2xl bg-off-white p-4 dark:bg-near-black">
            <p className="text-xs font-semibold text-stone dark:text-dark-text-secondary">
              {t('ui.shareableMapsCoords')}
            </p>
            <p className="mt-1 whitespace-pre-line break-all font-mono text-xs text-ink dark:text-off-white">
              {formattedLocationBlock ?? shareUrl}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-shakti-purple px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied!' : 'Copy Location'}
              </button>
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-shakti-purple px-3.5 py-2 text-xs font-bold text-shakti-purple cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={stopSharing}
            className="w-full rounded-xl border-2 border-error-red py-3 text-sm font-bold text-error-red hover:bg-error-red/5 cursor-pointer"
          >
            {t('ui.stopSharingLocation')}
          </button>
        </div>
      ) : (
        <div className="space-y-4 rounded-3xl border border-stone/15 bg-white p-6 dark:border-dark-border dark:bg-charcoal">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              {t('ui.durationUpTo8h')}
            </p>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {LIVE_LOCATION_DURATION_OPTIONS_HOURS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setHours(opt)}
                  className={`rounded-xl border py-2.5 text-sm font-bold cursor-pointer ${
                    hours === opt
                      ? 'border-shakti-purple bg-shakti-purple text-white'
                      : 'border-stone/20 text-ink dark:border-dark-border dark:text-off-white'
                  }`}
                >
                  {opt}h
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-2xl border border-stone/20 bg-off-white p-3.5 text-xs dark:border-dark-border dark:bg-near-black">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => {
                setConsentChecked(e.target.checked);
                if (e.target.checked) setConsentError(null);
              }}
              className="mt-0.5 accent-shakti-purple"
            />
            <span>
              I consent to share my real-time GPS coordinates with my {contacts.length} configured
              emergency contact(s) or via the Android Share sheet.
            </span>
          </label>

          {consentError && (
            <p className="rounded-xl bg-error-red/10 px-3 py-2 text-xs font-medium text-error-red">
              {consentError}
            </p>
          )}

          <button
            type="button"
            onClick={() => void startSharing()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-shakti-purple py-3.5 text-sm font-bold text-white shadow cursor-pointer"
          >
            <Share2 className="h-4 w-4" />
            {t('ui.startLiveShare')}
          </button>
        </div>
      )}
    </div>
  );
}

export function SafeJourneyScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.womenSafetyUser);
  const contacts = useUserStore((s) => s.emergencyContacts).filter((c) => !c.isPredefined);
  const currentLocation = useLocationStore((s) => s.currentLocation);

  const isJourneyActive = useLocationStore((s) => s.isSafeJourneyActive);
  const journeySessionId = useLocationStore((s) => s.safeJourneySessionId);
  const destinationName = useLocationStore((s) => s.safeJourneyDestination);
  const deadline = useLocationStore((s) => s.safeJourneyDeadline);
  const setSafeJourneyActive = useLocationStore((s) => s.setSafeJourneyActive);
  const setCurrentLocation = useLocationStore((s) => s.setCurrentLocation);
  const logSmsAlert = useSafetyStore((s) => s.logSmsAlert);
  const startSafeCheckIn = useSafetyStore((s) => s.startSafeCheckIn);
  const stopSafeCheckIn = useSafetyStore((s) => s.stopSafeCheckIn);
  const pushNotification = useAutomationStore((s) => s.pushNotification);
  const setJourneyEndpoints = useAutomationStore((s) => s.setJourneyEndpoints);
  const addJourneySummary = useAutomationStore((s) => s.addJourneySummary);
  const journeyStartedAt = useAutomationStore((s) => s.journeyStartedAt);
  const journeySummaries = useAutomationStore((s) => s.journeySummaries);

  const [destination, setDestination] = useState('');
  const [etaMinutes, setEtaMinutes] = useState<number>(60);
  const [now, setNow] = useState(Date.now());
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isJourneyActive) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isJourneyActive]);

  const remainingSeconds = deadline ? Math.max(0, Math.floor((deadline - now) / 1000)) : 0;
  const isWarning = remainingSeconds <= APP_CONFIG.SAFE_JOURNEY_ALERT_WARN_SECONDS;

  const startJourney = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const dest = destination.trim() || 'Home';
    const startedAt = Date.now();
    const exp = startedAt + etaMinutes * 60_000;
    const journeyId = `SRK-JRN-${startedAt}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    let loc = currentLocation;
    if (!loc) {
      const fresh = await requestFreshLocation();
      if (fresh.location) {
        setCurrentLocation(fresh.location, fresh.source);
        loc = fresh.location;
      }
    }

    const locUrl = loc
      ? getLocationUrl(loc.latitude, loc.longitude)
      : 'GPS location unavailable';
    setSafeJourneyActive(true, journeyId, dest, exp);
    setJourneyEndpoints(
      loc ? { latitude: loc.latitude, longitude: loc.longitude } : null,
      null,
      startedAt,
    );
    // Automatically start 5-minute stationary & walking detection with journey
    startSafeCheckIn(
      etaMinutes,
      contacts.map((c) => c.id),
      { stationaryDetectionEnabled: true },
    );
    setStatusNote(null);

    pushNotification({
      dedupeKey: `journey_started_${journeyId}`,
      type: 'journey_started',
      priority: 'normal',
      title: 'Safe Journey Started',
      message: `Monitoring ${dest} for ${etaMinutes} min with 5-min stop & unsafe-zone alerts.`,
    });
    useAlertHistoryStore
      .getState()
      .logAlert({
        type: 'journey_started',
        title: 'Safe Journey Started',
        description: `Monitoring ${dest} for ${etaMinutes} min.`,
        relatedId: journeyId,
        location: loc
          ? { latitude: loc.latitude, longitude: loc.longitude, locationUrl: locUrl }
          : null,
        contactsSummary: contacts.length > 0 ? contacts.map((c) => c.name).join(', ') : null,
        dedupeKey: `journey_started_${journeyId}`,
        language: profile?.language ?? 'en',
      });

    const msg = buildSafeJourneyStartMessage(
      profile?.name || 'SURAKSHAK User',
      dest,
      formatClockTime(new Date(exp)),
      locUrl,
      profile?.language ?? 'en',
    );
    logSmsAlert(
      'safe_journey',
      contacts.map((c) => c.name),
      [],
      locUrl,
      msg,
    );
  };

  const markArrived = (): void => {
    const dest = destinationName ?? 'Destination';
    const endedAt = Date.now();
    const msg = buildSafeJourneyArrivedMessage(
      profile?.name || 'SURAKSHAK User',
      dest,
      profile?.language ?? 'en',
    );
    const currentLocUrl = currentLocation
      ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
      : 'GPS location unavailable';
    logSmsAlert(
      'safe_journey',
      contacts.map((c) => c.name),
      [],
      currentLocUrl,
      msg,
    );
    useAlertHistoryStore.getState().logAlert({
      type: 'journey_arrival',
      title: 'Safe Journey Completed',
      description: `Arrived safely at ${dest}.`,
      relatedId: journeySessionId ?? null,
      location: currentLocation
        ? {
            latitude: currentLocation.latitude,
            longitude: currentLocation.longitude,
            locationUrl: currentLocUrl,
          }
        : null,
      contactsSummary: contacts.length > 0 ? contacts.map((c) => c.name).join(', ') : null,
      deliveryStatus: 'handoff_started',
      dedupeKey: `journey_done_${endedAt}`,
      language: profile?.language ?? 'en',
    });
    stopSafeCheckIn();
    setSafeJourneyActive(false);
    setJourneyEndpoints(null, null, null);
    addJourneySummary({
      id: journeySessionId ?? `SRK-JRN-${endedAt}`,
      destination: dest,
      startedAt: useAutomationStore.getState().journeyStartedAt ?? endedAt,
      endedAt,
      status: 'completed',
      stopAlertsTriggered: useSafetyStore.getState().stationaryAlertCount,
    });
    pushNotification({
      dedupeKey: `journey_done_${endedAt}`,
      type: 'journey_completed',
      priority: 'normal',
      title: 'Safe Journey Completed',
      message: `Arrived safely at ${dest}. Location & motion monitoring stopped.`,
    });
    setStatusNote(`Marked safely arrived at ${dest}!`);
  };

  const extendEta = (): void => {
    const nextDeadline = (deadline ?? Date.now()) + 15 * 60_000;
    setSafeJourneyActive(
      true,
      journeySessionId ?? `SRK-JRN-${Date.now()}`,
      destinationName ?? 'Destination',
      nextDeadline,
    );
    const msg = buildSafeJourneyEtaExtendedMessage(
      profile?.name || 'SURAKSHAK User',
      destinationName ?? 'Destination',
      formatClockTime(new Date(nextDeadline)),
      profile?.language ?? 'en',
    );
    const currentLocUrl = currentLocation
      ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
      : 'GPS location unavailable';
    logSmsAlert(
      'safe_journey',
      contacts.map((c) => c.name),
      [],
      currentLocUrl,
      msg,
    );
  };

  const cancelJourney = (): void => {
    const dest = destinationName ?? 'Destination';
    const endedAt = Date.now();
    const msg = buildSafeJourneyCancelledMessage(
      profile?.name || 'SURAKSHAK User',
      dest,
      profile?.language ?? 'en',
    );
    const currentLocUrl = currentLocation
      ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
      : 'GPS location unavailable';
    logSmsAlert(
      'safe_journey',
      contacts.map((c) => c.name),
      [],
      currentLocUrl,
      msg,
    );
    stopSafeCheckIn();
    setSafeJourneyActive(false);
    setJourneyEndpoints(null, null, null);
    addJourneySummary({
      id: journeySessionId ?? `SRK-JRN-${endedAt}`,
      destination: dest,
      startedAt: journeyStartedAt ?? endedAt,
      endedAt,
      status: 'cancelled',
      stopAlertsTriggered: useSafetyStore.getState().stationaryAlertCount,
    });
    useAlertHistoryStore.getState().logAlert({
      type: 'journey_safety_event',
      title: 'Safe Journey Cancelled',
      description: `Journey to ${dest} was cancelled.`,
      relatedId: journeySessionId ?? null,
      language: profile?.language ?? 'en',
    });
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
            {t('home.safeJourney')}
          </h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            ETA Watchdog • Auto-alerts contacts if check-in is missed
          </p>
        </div>
      </div>

      {statusNote && (
        <div className="flex items-center gap-2 rounded-2xl border border-forest-green/40 bg-forest-green/10 p-4 text-sm font-semibold text-forest-green">
          <CheckCircle2 className="h-5 w-5" />
          {statusNote}
        </div>
      )}

      {isJourneyActive ? (
        <div className="space-y-5 rounded-3xl border border-shakti-purple/35 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-charcoal">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Navigation className="h-5 w-5 text-shakti-purple" />
              <span className="font-bold text-ink dark:text-off-white">
                Heading to {destinationName}
              </span>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                isWarning
                  ? 'bg-primary-red/15 text-primary-red'
                  : 'bg-forest-green/15 text-forest-green'
              }`}
            >
              {remainingSeconds === 0 ? 'Overdue Grace' : 'Monitoring'}
            </span>
          </div>

          <div className="rounded-2xl bg-off-white p-6 text-center dark:bg-near-black">
            <p className="text-xs uppercase tracking-wider text-stone dark:text-dark-text-secondary">
              {t('ui.timeRemaining')}
            </p>
            <p
              className={`mt-2 font-mono text-4xl font-black tabular-nums ${
                isWarning ? 'text-primary-red' : 'text-ink dark:text-off-white'
              }`}
            >
              {formatCountdown(remainingSeconds)}
            </p>
            {deadline && (
              <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                Expected arrival: {formatClockTime(new Date(deadline))}
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={markArrived}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest-green py-3.5 text-sm font-bold text-white shadow cursor-pointer"
            >
              <CheckCircle2 className="h-5 w-5" />
              I&apos;ve Arrived Safely
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={extendEta}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-shakti-purple py-2.5 text-xs font-bold text-shakti-purple cursor-pointer"
              >
                <Clock className="h-4 w-4" />
                {t('ui.extend15m')}
              </button>
              <button
                type="button"
                onClick={cancelJourney}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone/25 py-2.5 text-xs font-bold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
              >
                <ShieldAlert className="h-4 w-4" />
                {t('ui.cancelJourney')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => void startJourney(e)}
          className="space-y-5 rounded-3xl border border-stone/15 bg-white p-6 dark:border-dark-border dark:bg-charcoal"
        >
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              Destination
            </label>
            <div className="relative mt-1.5">
              <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-shakti-purple" />
              <input
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Andheri West Metro Station"
                className="w-full rounded-xl border border-stone/20 bg-off-white py-2.5 pl-10 pr-4 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
                {t('ui.estimatedTravelTime')}
              </label>
              <span className="text-xs font-bold text-shakti-purple">
                {formatEta(etaMinutes)}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {SAFE_JOURNEY_ETA_PRESETS_MINUTES.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setEtaMinutes(mins)}
                  className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                    etaMinutes === mins
                      ? 'border-shakti-purple bg-shakti-purple text-white'
                      : 'border-stone/20 text-ink dark:border-dark-border dark:text-off-white'
                  }`}
                >
                  {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-shakti-purple py-3.5 text-sm font-bold text-white shadow cursor-pointer"
          >
            <Navigation className="h-4 w-4" />
            {t('ui.startJourneyWatchdog')}
          </button>
        </form>
      )}
    </div>
  );
}
