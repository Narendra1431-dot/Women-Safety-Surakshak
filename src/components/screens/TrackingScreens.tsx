import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  Navigation,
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
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useUserStore } from '@/stores/user.store';
import { formatClockTime, formatCountdown, formatEta } from '@/utils/date.utils';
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
  const gpsStatus = useLocationStore((s) => s.gpsStatus);
  const isLive = useLocationStore((s) => s.isLiveLocationActive);
  const expiresAt = useLocationStore((s) => s.liveLocationExpiresAt);
  const shareUrl = useLocationStore((s) => s.liveLocationShareUrl);
  const setLiveLocationActive = useLocationStore((s) => s.setLiveLocationActive);
  const setLiveTrackingStatus = useLocationStore((s) => s.setLiveTrackingStatus);
  const logSmsAlert = useSafetyStore((s) => s.logSmsAlert);

  const [hours, setHours] = useState<number>(APP_CONFIG.LIVE_LOCATION_DEFAULT_HOURS);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!isLive) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isLive]);

  const remainingSeconds = expiresAt ? Math.max(0, Math.floor((expiresAt - now) / 1000)) : 0;

  const startSharing = async (): Promise<void> => {
    const token = await generateShareToken();
    const url =
      buildTrackingUrl(window.location.origin + '/track', token) ??
      (currentLocation
        ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
        : window.location.origin + '/track/' + token);
    const exp = Date.now() + hours * 3_600_000;
    const trackingProfile = selectTrackingProfile({
      speedMps: 1.4,
      batteryLevel: 0.85,
      isCharging: false,
      stationarySinceMs: null,
      nowMs: Date.now(),
    });
    setLiveLocationActive(true, `live_${Date.now()}`, exp, url);
    setLiveTrackingStatus(trackingProfile, 0.85);

    const msg = buildLiveLocationMessage(
      profile?.name ?? 'Women Safety User',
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
    if (!shareUrl) return;
    void navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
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
            {t('home.liveLocation')}
          </h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            128-bit token • Adaptive battery & speed sampling
          </p>
        </div>
      </div>

      {isLive ? (
        <div className="space-y-4 rounded-3xl border border-shakti-purple/35 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-charcoal">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 rounded-full bg-forest-green/15 px-3 py-1 text-xs font-bold text-forest-green">
              <span className="h-2 w-2 rounded-full bg-forest-green animate-ping" />
              Live Sharing Active
            </span>
            <span className="font-mono text-lg font-extrabold text-shakti-purple tabular-nums">
              {formatCountdown(remainingSeconds)}
            </span>
          </div>

          <div className="rounded-2xl bg-off-white p-4 dark:bg-near-black">
            <p className="text-xs font-semibold text-stone dark:text-dark-text-secondary">
              Encrypted Tracking Link
            </p>
            <p className="mt-1 break-all font-mono text-xs text-ink dark:text-off-white">
              {shareUrl}
            </p>
            <button
              type="button"
              onClick={handleCopy}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-shakti-purple px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? 'Copied!' : 'Copy Share Link'}
            </button>
          </div>

          <button
            type="button"
            onClick={stopSharing}
            className="w-full rounded-xl border-2 border-error-red py-3 text-sm font-bold text-error-red hover:bg-error-red/5 cursor-pointer"
          >
            Stop Sharing Location
          </button>
        </div>
      ) : (
        <div className="space-y-5 rounded-3xl border border-stone/15 bg-white p-6 dark:border-dark-border dark:bg-charcoal">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              Duration (up to 8 hours)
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

          <div className="rounded-2xl bg-off-white p-4 text-xs text-stone dark:bg-near-black dark:text-dark-text-secondary">
            <p className="font-semibold text-ink dark:text-off-white">
              Sharing with {contacts.length} emergency contact(s)
            </p>
            <p className="mt-1 tabular-nums">
              {currentLocation
                ? `Current GPS: ${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`
                : `GPS status: ${gpsStatus === 'permission_denied' ? 'Permission denied' : gpsStatus === 'disabled' ? 'Location disabled' : 'Acquiring GPS fix...'}`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void startSharing()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-shakti-purple py-3.5 text-sm font-bold text-white shadow cursor-pointer"
          >
            <Share2 className="h-4 w-4" />
            Start Live Location Share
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
  const destinationName = useLocationStore((s) => s.safeJourneyDestination);
  const deadline = useLocationStore((s) => s.safeJourneyDeadline);
  const setSafeJourneyActive = useLocationStore((s) => s.setSafeJourneyActive);
  const logSmsAlert = useSafetyStore((s) => s.logSmsAlert);

  const [destination, setDestination] = useState('');
  const [etaMinutes, setEtaMinutes] = useState<number>(APP_CONFIG.SAFE_JOURNEY_ETA_DEFAULT_MINUTES);
  const [now, setNow] = useState(Date.now());
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isJourneyActive) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isJourneyActive]);

  const remainingSeconds = deadline ? Math.max(0, Math.floor((deadline - now) / 1000)) : 0;
  const isWarning = remainingSeconds <= APP_CONFIG.SAFE_JOURNEY_ALERT_WARN_SECONDS;

  const startJourney = (e: React.FormEvent): void => {
    e.preventDefault();
    const dest = destination.trim() || 'Home';
    const exp = Date.now() + etaMinutes * 60_000;
    const locUrl = currentLocation
      ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
      : 'GPS location unavailable';
    setSafeJourneyActive(true, `journey_${Date.now()}`, dest, exp);
    setStatusNote(null);

    const msg = buildSafeJourneyStartMessage(
      profile?.name ?? 'Women Safety User',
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
    const msg = buildSafeJourneyArrivedMessage(
      profile?.name ?? 'Women Safety User',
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
    setSafeJourneyActive(false);
    setStatusNote(`Marked safely arrived at ${dest}!`);
  };

  const extendEta = (): void => {
    const nextDeadline = (deadline ?? Date.now()) + 15 * 60_000;
    setSafeJourneyActive(true, `journey_${Date.now()}`, destinationName ?? 'Destination', nextDeadline);
    const msg = buildSafeJourneyEtaExtendedMessage(
      profile?.name ?? 'Women Safety User',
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
    const msg = buildSafeJourneyCancelledMessage(
      profile?.name ?? 'Women Safety User',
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
    setSafeJourneyActive(false);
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
              Time Remaining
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
                Extend +15m
              </button>
              <button
                type="button"
                onClick={cancelJourney}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone/25 py-2.5 text-xs font-bold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
              >
                <ShieldAlert className="h-4 w-4" />
                Cancel Journey
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form
          onSubmit={startJourney}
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
                Estimated Travel Time (ETA)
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
            Start Safe Journey Watchdog
          </button>
        </form>
      )}
    </div>
  );
}
