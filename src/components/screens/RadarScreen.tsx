import { ArrowLeft, Info, Lock, MapPin, Radio, RefreshCw, ShieldCheck, Square, Users, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmergencyAlertButton } from '@/components/radar/EmergencyAlertButton';
import { NearbyParticipants } from '@/components/radar/NearbyParticipants';
import { RadarDisplay } from '@/components/radar/RadarDisplay';
import { RadarStatus } from '@/components/radar/RadarStatus';
import { isAndroidNativeApp } from '@/services/android/surakshak-native';
import { requestFreshLocation } from '@/services/location.service';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useRadarStore } from '@/stores/radar.store';
import { useUserStore } from '@/stores/user.store';
import type { Language } from '@/types/user.types';
import { formatTimestamp } from '@/utils/date.utils';

export interface RadarScreenProps {
  onBack: () => void;
}

export function RadarScreen({ onBack }: RadarScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.womenSafetyUser);
  const contacts = useUserStore((s) => s.emergencyContacts);
  const currentLocation = useLocationStore((s) => s.currentLocation);
  const locationSource = useLocationStore((s) => s.locationSource);
  const gpsStatus = useLocationStore((s) => s.gpsStatus);
  const setCurrentLocation = useLocationStore((s) => s.setCurrentLocation);
  const setGpsStatus = useLocationStore((s) => s.setGpsStatus);

  const anonymousId = useRadarStore((s) => s.anonymousId);
  const scanState = useRadarStore((s) => s.scanState);
  const bluetoothStatus = useRadarStore((s) => s.bluetoothStatus);
  const wifiAwareStatus = useRadarStore((s) => s.wifiAwareStatus);
  const internetConnected = useRadarStore((s) => s.internetConnected);
  const shareLocationEnabled = useRadarStore((s) => s.shareLocationEnabled);
  const relayEnabled = useRadarStore((s) => s.relayEnabled);
  const participants = useRadarStore((s) => s.participants);
  const activeAlert = useRadarStore((s) => s.activeAlert);
  const alertHistory = useRadarStore((s) => s.alertHistory);
  const receivedAlerts = useRadarStore((s) => s.receivedAlerts);
  const bleDeliveryNote = useRadarStore((s) => s.bleDeliveryNote);
  const peerDeliveryStates = useRadarStore((s) => s.peerDeliveryStates);
  const lastError = useRadarStore((s) => s.lastError);
  const customMessage = useRadarStore((s) => s.customMessage);

  const initializeRadar = useRadarStore((s) => s.initializeRadar);
  const startRadar = useRadarStore((s) => s.startRadar);
  const stopRadar = useRadarStore((s) => s.stopRadar);
  const setInternetConnected = useRadarStore((s) => s.setInternetConnected);
  const setShareLocationEnabled = useRadarStore((s) => s.setShareLocationEnabled);
  const setRelayEnabled = useRadarStore((s) => s.setRelayEnabled);
  const setCustomMessage = useRadarStore((s) => s.setCustomMessage);
  const rotateAnonymousId = useRadarStore((s) => s.rotateAnonymousId);
  const pairViaWebBluetooth = useRadarStore((s) => s.pairViaWebBluetooth);
  const requestPeerConnection = useRadarStore((s) => s.requestPeerConnection);
  const respondPeerConnection = useRadarStore((s) => s.respondPeerConnection);
  const sendDirectPeerAlert = useRadarStore((s) => s.sendDirectPeerAlert);
  const sendEmergencyAlert = useRadarStore((s) => s.sendEmergencyAlert);
  const cancelActiveAlert = useRadarStore((s) => s.cancelActiveAlert);

  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);

  useEffect(() => {
    void initializeRadar();
    const handleOnline = (): void => setInternetConnected(true);
    const handleOffline = (): void => setInternetConnected(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [initializeRadar, setInternetConnected]);

  const handleRefreshGps = async (): Promise<void> => {
    setGpsStatus('acquiring');
    const res = await requestFreshLocation();
    if (res.location) {
      setCurrentLocation(res.location, res.source);
    } else {
      setGpsStatus(res.status, res.error);
    }
  };

  const directCount = participants.filter((p) => p.hopCount <= 1).length;
  const relayCount = participants.filter((p) => p.hopCount > 1).length;
  const onlineCount = internetConnected ? 1 : 0;
  const webBluetoothSupported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;

  const gpsText = currentLocation
    ? `${locationSource === 'last_known' ? t('radar.gpsLastKnown') : t('radar.gpsLive')}: ${currentLocation.latitude.toFixed(4)}, ${currentLocation.longitude.toFixed(4)}${currentLocation.accuracy !== undefined ? ` (±${Math.round(currentLocation.accuracy)} m)` : ''}`
    : gpsStatus === 'permission_denied'
      ? t('radar.gpsPermissionDenied')
      : gpsStatus === 'disabled'
        ? t('radar.gpsDisabled')
        : gpsStatus === 'unavailable'
          ? t('radar.gpsUnavailable')
          : t('radar.gpsAcquiring');

  return (
    <div data-testid="radar-screen" className="space-y-4 pb-8">
      {/* TOP HEADER */}
      <header className="flex items-center justify-between gap-2 border-b border-stone/15 pb-3 dark:border-dark-border">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('common.back')}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-stone/20 bg-white text-ink dark:border-dark-border dark:bg-charcoal dark:text-off-white cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="text-center">
          <h1 className="text-base font-extrabold tracking-wide text-ink dark:text-off-white">
            {t('radar.title')}
          </h1>
          <p className="font-mono text-xs text-stone dark:text-dark-text-secondary">
            {anonymousId}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPrivacyOpen(true)}
          aria-label={t('radar.privacyTitle')}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-stone/20 bg-white text-shakti-purple dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <Info className="h-5 w-5" />
        </button>
      </header>

      {!isAndroidNativeApp() && (
        <div className="flex items-start gap-2 rounded-2xl border border-indigo-500/25 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-ink dark:text-off-white">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
          <span>{t('radar.browserNotice')}</span>
        </div>
      )}

      {/* CONNECTIVITY + COUNTS */}
      <RadarStatus
        bluetoothStatus={bluetoothStatus}
        wifiAwareStatus={wifiAwareStatus}
        internetConnected={internetConnected}
        nearbyCount={participants.length}
        directCount={directCount}
        relayCount={relayCount}
        onlineCount={onlineCount}
      />

      {lastError && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
          {lastError}
        </div>
      )}

      {bleDeliveryNote && (
        <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 text-xs font-medium text-ink dark:text-off-white">
          {bleDeliveryNote}
        </div>
      )}

      {receivedAlerts.length > 0 && (
        <div className="rounded-3xl border border-error-red/40 bg-error-red/10 p-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-error-red">
            {t('ui.incomingBleAlerts')} ({receivedAlerts.length})
          </h2>
          <div className="mt-2 space-y-2">
            {receivedAlerts.slice(0, 5).map((rx) => (
              <div
                key={rx.id}
                className="rounded-2xl border border-error-red/25 bg-white p-3 text-xs dark:bg-charcoal"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-error-red">{rx.senderId}</span>
                  <span className="text-[11px] text-stone dark:text-dark-text-secondary">
                    {formatTimestamp(new Date(rx.timestamp))}
                  </span>
                </div>
                <p className="mt-1 font-medium text-ink dark:text-off-white">{rx.message}</p>
                {rx.latitude !== null && rx.longitude !== null && (
                  <a
                    href={`https://maps.google.com/?q=${rx.latitude},${rx.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 font-bold text-shakti-purple underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {rx.latitude.toFixed(5)}, {rx.longitude.toFixed(5)}
                    {rx.accuracy !== null ? ` (±${Math.round(rx.accuracy)}m)` : ''}
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REAL-TIME GPS STATUS CARD */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-stone/15 bg-white px-4 py-3 dark:border-dark-border dark:bg-charcoal">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-ink dark:text-off-white">
            <MapPin className="h-4 w-4 text-shakti-purple" />
            <span>{t('radar.gpsStatusLabel')}</span>
          </div>
          <p
            data-testid="radar-gps-status"
            className="mt-1 truncate text-xs text-stone dark:text-dark-text-secondary tabular-nums"
          >
            {gpsText}
          </p>
          <p className="mt-0.5 text-[11px] text-stone dark:text-dark-text-secondary">
            <Lock className="mr-1 inline h-3 w-3 text-forest-green" />
            {t('radar.encryptionActiveLabel')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRefreshGps()}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-stone/20 px-3 py-2 text-xs font-bold text-shakti-purple hover:bg-off-white dark:border-dark-border dark:text-purple-300 dark:hover:bg-near-black cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t('radar.refreshGps')}
        </button>
      </div>

      {/* CENTER 360 RADAR + START/STOP */}
      <div className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <RadarDisplay
          scanState={scanState}
          participants={participants}
          onSelectParticipant={() => setParticipantsOpen(true)}
        />

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (scanState === 'scanning') {
                stopRadar();
              } else {
                void startRadar();
              }
            }}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
              scanState === 'scanning'
                ? 'border-2 border-shakti-purple bg-transparent text-shakti-purple dark:text-purple-300'
                : 'bg-shakti-purple text-white shadow-md'
            }`}
          >
            {scanState === 'scanning' ? (
              <>
                <Square className="h-4 w-4" />
                {t('radar.stopRadar')}
              </>
            ) : (
              <>
                <Radio className="h-4 w-4" />
                {t('radar.startRadar')}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={rotateAnonymousId}
            aria-label="Rotate anonymous ID"
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-stone/20 px-4 py-2.5 text-xs font-bold text-ink hover:bg-off-white dark:border-dark-border dark:text-off-white dark:hover:bg-near-black cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            ID
          </button>
        </div>
      </div>

      {/* BOTTOM CONTROLS */}
      <button
        type="button"
        onClick={() => setParticipantsOpen(true)}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-shakti-purple px-4 py-3 text-sm font-bold text-white shadow cursor-pointer"
      >
        <Users className="h-4 w-4" />
        {t('radar.viewNearbyUsers')} ({participants.length})
      </button>

      <div className="divide-y divide-stone/10 rounded-3xl border border-stone/15 bg-white dark:divide-dark-border dark:border-dark-border dark:bg-charcoal">
        <label className="flex cursor-pointer items-center justify-between gap-4 p-4">
          <div>
            <p className="text-sm font-bold text-ink dark:text-off-white">
              {t('radar.shareMyLocation')}
            </p>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              {t('radar.shareMyLocationDesc')}
            </p>
            {!shareLocationEnabled && (
              <p className="mt-0.5 text-[11px] font-medium text-stone dark:text-dark-text-secondary">
                {t('radar.locationOmittedNotice')}
              </p>
            )}
          </div>
          <input
            type="checkbox"
            checked={shareLocationEnabled}
            onChange={(e) => setShareLocationEnabled(e.target.checked)}
            aria-label={t('radar.shareMyLocation')}
            className="h-5 w-5 accent-shakti-purple"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-4 p-4">
          <div>
            <p className="text-sm font-bold text-ink dark:text-off-white">
              {t('radar.allowRelay')}
            </p>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              {t('radar.allowRelayDesc')}
            </p>
          </div>
          <input
            type="checkbox"
            checked={relayEnabled}
            onChange={(e) => setRelayEnabled(e.target.checked)}
            aria-label={t('radar.allowRelay')}
            className="h-5 w-5 accent-shakti-purple"
          />
        </label>
      </div>

      <EmergencyAlertButton
        message={customMessage}
        onChangeMessage={setCustomMessage}
        onSendAlert={() =>
          sendEmergencyAlert({
            senderName: user?.name ?? 'Women Safety User',
            language: ((i18n.language as Language) || 'en'),
            latitude: currentLocation?.latitude ?? null,
            longitude: currentLocation?.longitude ?? null,
            accuracy: currentLocation?.accuracy ?? null,
            contacts,
          })
        }
        onCancelAlert={cancelActiveAlert}
        activeAlert={activeAlert}
      />

      {/* RECENT RADAR ALERT HISTORY */}
      <div className="rounded-3xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          {t('radar.alertHistoryTitle')} ({alertHistory.length})
        </h2>
        {alertHistory.length === 0 ? (
          <p className="mt-2 text-xs text-stone dark:text-dark-text-secondary">
            {t('radar.alertHistoryEmpty')}
          </p>
        ) : (
          <div className="mt-2.5 divide-y divide-stone/10 dark:divide-dark-border">
            {alertHistory.slice(0, 5).map((item) => (
              <div key={item.alertId} className="py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink dark:text-off-white">
                    {item.ackStatus === 'delivered'
                      ? t('radar.ackDelivered')
                      : item.ackStatus === 'pending'
                        ? t('radar.ackPending')
                        : item.ackStatus === 'no_peer_ack'
                          ? t('radar.ackNoPeerAck')
                          : item.ackStatus === 'cancelled'
                            ? t('radar.alertCancelled')
                            : t('radar.ackFailed')}
                  </span>
                  <span className="text-[11px] text-stone dark:text-dark-text-secondary tabular-nums">
                    {formatTimestamp(new Date(item.createdAt))}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-stone dark:text-dark-text-secondary">
                  {item.message} ·{' '}
                  {item.sharedLocation && item.latitude !== null && item.longitude !== null
                    ? `${item.latitude.toFixed(4)}, ${item.longitude.toFixed(4)}`
                    : 'GPS omitted'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <NearbyParticipants
        visible={participantsOpen}
        participants={participants}
        webBluetoothSupported={webBluetoothSupported}
        onClose={() => setParticipantsOpen(false)}
        onScanWebBluetooth={() => void pairViaWebBluetooth()}
        onRequestConnection={requestPeerConnection}
        onRespondConnection={respondPeerConnection}
        bleDeliveryNote={bleDeliveryNote}
        peerDeliveryStates={peerDeliveryStates}
        onSendDirectAlert={(participantId) =>
          void sendDirectPeerAlert({
            participantId,
            language: ((i18n.language as Language) || 'en'),
            latitude: currentLocation?.latitude ?? null,
            longitude: currentLocation?.longitude ?? null,
            accuracy: currentLocation?.accuracy ?? null,
          })
        }
      />

      {privacyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-ink dark:text-off-white">
                {t('radar.privacyTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setPrivacyOpen(false)}
                aria-label={t('common.close')}
                className="rounded-full p-1 text-stone cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-stone dark:text-dark-text-secondary">
              {t('radar.privacyBody')}
            </p>
            <button
              type="button"
              onClick={() => setPrivacyOpen(false)}
              className="min-h-11 w-full rounded-2xl bg-shakti-purple py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
