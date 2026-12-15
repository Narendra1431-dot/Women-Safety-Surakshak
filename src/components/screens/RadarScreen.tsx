import {
  ArrowLeft,
  Ban,
  Check,
  Flag,
  Info,
  Lock,
  MapPin,
  MessageCircle,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Square,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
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
  const [activeChatPeerId, setActiveChatPeerId] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [chatFeedback, setChatFeedback] = useState<string | null>(null);

  const discoverable = useRadarStore((s) => s.discoverable);
  const setDiscoverable = useRadarStore((s) => s.setDiscoverable);
  const verifiedUsers = useRadarStore((s) => s.verifiedUsers);
  const messagesByPeer = useRadarStore((s) => s.messagesByPeer);
  const syncPresenceAndResolve = useRadarStore((s) => s.syncPresenceAndResolve);
  const sendVerifiedConnectionRequest = useRadarStore((s) => s.sendVerifiedConnectionRequest);
  const respondVerifiedConnection = useRadarStore((s) => s.respondVerifiedConnection);
  const loadChatHistory = useRadarStore((s) => s.loadChatHistory);
  const sendChatMessage = useRadarStore((s) => s.sendChatMessage);
  const blockVerifiedUser = useRadarStore((s) => s.blockVerifiedUser);
  const reportVerifiedUser = useRadarStore((s) => s.reportVerifiedUser);

  const currentUserId = user?.userId ?? 'guest_user';
  const currentDisplayName = user?.name || 'Surakshak User';
  const genericBluetoothDevices = participants.filter(
    (p) => p.deviceCategory === 'normal_bluetooth',
  );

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

  useEffect(() => {
    if (scanState !== 'scanning' || !internetConnected) return;
    void syncPresenceAndResolve({
      userId: currentUserId,
      displayName: currentDisplayName,
      latitude: currentLocation?.latitude ?? null,
      longitude: currentLocation?.longitude ?? null,
      accuracy: currentLocation?.accuracy ?? null,
    });
    const interval = window.setInterval(() => {
      void syncPresenceAndResolve({
        userId: currentUserId,
        displayName: currentDisplayName,
        latitude: currentLocation?.latitude ?? null,
        longitude: currentLocation?.longitude ?? null,
        accuracy: currentLocation?.accuracy ?? null,
      });
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [
    currentDisplayName,
    currentLocation?.accuracy,
    currentLocation?.latitude,
    currentLocation?.longitude,
    currentUserId,
    internetConnected,
    scanState,
    syncPresenceAndResolve,
  ]);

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

      {/* SECTION A: NEARBY SURAKSHAK USERS */}
      <div
        data-testid="nearby-surakshak-users-section"
        className="rounded-3xl border border-shakti-purple/25 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-ink dark:text-off-white">
              <UserCheck className="h-4 w-4 text-shakti-purple" />
              {t('radarComm.nearbySurakshakUsers', 'Nearby Surakshak Users')} ({verifiedUsers.length})
            </h2>
            <p className="text-[11px] text-stone dark:text-dark-text-secondary">
              {t('radarComm.verifiedIdentityDesc', 'Authenticated Surakshak accounts via BLE & backend')}
            </p>
          </div>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-ink dark:text-off-white cursor-pointer">
            <input
              type="checkbox"
              checked={discoverable}
              onChange={(e) => setDiscoverable(e.target.checked)}
              className="h-4 w-4 accent-shakti-purple"
            />
            {t('radarComm.discoverable', 'Discoverable')}
          </label>
        </div>

        {verifiedUsers.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-off-white p-3 text-xs text-stone dark:bg-near-black dark:text-dark-text-secondary">
            {t('radarComm.noSurakshakUsers', 'No verified nearby Surakshak users discovered yet.')}
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {verifiedUsers.map((peer) => (
              <div
                key={peer.userId}
                data-testid={`surakshak-user-${peer.userId}`}
                className="rounded-2xl border border-stone/15 bg-off-white p-3 dark:border-dark-border dark:bg-near-black"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-ink dark:text-off-white">
                        {peer.displayName}
                      </span>
                      <span className="rounded-md bg-forest-green/15 px-1.5 py-0.5 text-[10px] font-bold text-forest-green">
                        {peer.discoveryMethod.toUpperCase()}
                      </span>
                      <span className="rounded-md bg-shakti-purple/10 px-1.5 py-0.5 text-[10px] font-semibold text-shakti-purple">
                        {peer.online ? t('radarComm.online', 'Online') : t('radarComm.offline', 'Offline')}
                      </span>
                    </div>
                    {peer.approxMeters !== null && (
                      <p className="mt-0.5 text-[11px] text-stone dark:text-dark-text-secondary">
                        ~{peer.approxMeters} m
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={t('radarComm.block', 'Block')}
                      onClick={() => void blockVerifiedUser(currentUserId, peer.userId)}
                      className="rounded-lg p-1.5 text-stone hover:bg-error-red/10 hover:text-error-red cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={t('radarComm.report', 'Report')}
                      onClick={() => void reportVerifiedUser(currentUserId, peer.userId, 'user_report')}
                      className="rounded-lg p-1.5 text-stone hover:bg-amber-500/10 hover:text-amber-600 cursor-pointer"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {peer.connectionStatus === 'none' && (
                    <button
                      type="button"
                      onClick={() =>
                        void sendVerifiedConnectionRequest(
                          currentUserId,
                          peer.userId,
                          currentDisplayName,
                        )
                      }
                      className="rounded-xl bg-shakti-purple px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      {t('radarComm.connect', 'Connect')}
                    </button>
                  )}
                  {peer.connectionStatus === 'pending_outgoing' && (
                    <span className="rounded-xl bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      {t('radar.connectionPending', 'Pending')}
                    </span>
                  )}
                  {peer.connectionStatus === 'pending_incoming' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void respondVerifiedConnection(currentUserId, peer.userId, true)
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-forest-green px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {t('radar.acceptConnection', 'Accept')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void respondVerifiedConnection(currentUserId, peer.userId, false)
                        }
                        className="rounded-xl border border-stone/20 px-3 py-1.5 text-xs font-semibold text-stone cursor-pointer"
                      >
                        {t('radar.declineConnection', 'Decline')}
                      </button>
                    </>
                  )}
                  {peer.connectionStatus === 'accepted' && (
                    <>
                      <span className="rounded-xl bg-forest-green/15 px-2.5 py-1.5 text-xs font-bold text-forest-green">
                        {t('radarComm.connected', 'Connected')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveChatPeerId(peer.userId);
                          void loadChatHistory(currentUserId, peer.userId);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-shakti-purple px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {t('radarComm.sendMessage', 'Send Message')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeChatPeerId && (
          <div
            data-testid="radar-chat-drawer"
            className="mt-3 rounded-2xl border border-shakti-purple/30 bg-off-white p-3 dark:bg-near-black"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-ink dark:text-off-white">
                {verifiedUsers.find((u) => u.userId === activeChatPeerId)?.displayName ?? activeChatPeerId}
              </span>
              <button
                type="button"
                onClick={() => setActiveChatPeerId(null)}
                className="text-xs font-semibold text-stone cursor-pointer"
              >
                {t('common.close')}
              </button>
            </div>
            <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl bg-white p-2 dark:bg-charcoal">
              {(messagesByPeer[activeChatPeerId] ?? []).map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-2.5 py-1.5 text-xs ${
                    m.senderId === currentUserId
                      ? 'ml-6 bg-shakti-purple/15 text-ink dark:text-off-white'
                      : 'mr-6 bg-stone/10 text-ink dark:text-off-white'
                  }`}
                >
                  <p>{m.text}</p>
                  <span className="text-[10px] text-stone dark:text-dark-text-secondary">
                    {new Date(m.createdAt).toLocaleTimeString()} •{' '}
                    {m.status === 'delivered'
                      ? t('radarComm.messageDelivered', 'Message Delivered')
                      : t('radarComm.messageSent', 'Message Sent')}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder={t('radarComm.sendMessage', 'Send Message')}
                className="flex-1 rounded-xl border border-stone/20 bg-white px-3 py-1.5 text-xs dark:border-dark-border dark:bg-charcoal dark:text-off-white"
              />
              <button
                type="button"
                onClick={() => {
                  const text = chatDraft.trim();
                  if (!text) return;
                  setChatDraft('');
                  void sendChatMessage({
                    userId: currentUserId,
                    senderName: currentDisplayName,
                    recipientId: activeChatPeerId,
                    text,
                  }).then((res) => {
                    if (res.queuedOffline) {
                      setChatFeedback(t('radarComm.offline', 'Offline'));
                    } else if (res.error) {
                      setChatFeedback(res.error);
                    } else {
                      setChatFeedback(null);
                    }
                  });
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-shakti-purple px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
            {chatFeedback && <p className="mt-1 text-[11px] text-amber-600">{chatFeedback}</p>}
          </div>
        )}
      </div>

      {/* SECTION B: OTHER BLUETOOTH DEVICES */}
      <div
        data-testid="other-bluetooth-devices-section"
        className="rounded-3xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
      >
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          {t('radarComm.otherBluetoothDevices', 'Other Bluetooth Devices')} ({genericBluetoothDevices.length})
        </h2>
        <p className="mt-1 text-[11px] text-stone dark:text-dark-text-secondary">
          {t('radarComm.genericBtNotice', 'Generic BLE devices are anonymized and never treated as Surakshak users.')}
        </p>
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
