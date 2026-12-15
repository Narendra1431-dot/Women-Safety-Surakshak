import { Bluetooth, Check, ShieldAlert, X } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { BlePeerDeliveryState } from '@/stores/radar.store';
import type { RadarParticipant } from '@/types/radar.types';

export interface NearbyParticipantsProps {
  visible: boolean;
  participants: RadarParticipant[];
  webBluetoothSupported: boolean;
  onClose: () => void;
  onScanWebBluetooth: () => void;
  onRequestConnection: (participantId: string) => void;
  onRespondConnection: (participantId: string, accepted: boolean) => void;
  onSendDirectAlert?: (participantId: string) => void;
  bleDeliveryNote?: string | null;
  peerDeliveryStates?: Record<string, BlePeerDeliveryState>;
}

export function NearbyParticipants({
  visible,
  participants,
  webBluetoothSupported,
  onClose,
  onScanWebBluetooth,
  onRequestConnection,
  onRespondConnection,
  onSendDirectAlert,
  bleDeliveryNote,
  peerDeliveryStates,
}: NearbyParticipantsProps): React.JSX.Element | null {
  const { t } = useTranslation();

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('radar.participantsTitle')}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
    >
      <div className="max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-charcoal sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-ink dark:text-off-white">
            {t('radar.participantsTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-stone hover:bg-off-white dark:hover:bg-near-black cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {webBluetoothSupported && (
          <button
            type="button"
            onClick={onScanWebBluetooth}
            className="mb-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-shakti-purple/40 bg-shakti-purple/10 px-4 py-2.5 text-xs font-bold text-shakti-purple hover:bg-shakti-purple/15 cursor-pointer"
          >
            <Bluetooth className="h-4 w-4" />
            {t('ui.pairBlePeer')}
          </button>
        )}

        {bleDeliveryNote && (
          <div className="mb-3 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-xs text-ink dark:text-off-white">
            {bleDeliveryNote}
          </div>
        )}

        {participants.length === 0 ? (
          <div className="rounded-2xl border border-stone/15 bg-off-white p-5 text-center dark:border-dark-border dark:bg-near-black">
            <ShieldAlert className="mx-auto mb-2 h-6 w-6 text-stone dark:text-dark-text-secondary" />
            <p className="text-xs leading-relaxed text-stone dark:text-dark-text-secondary">
              {t('radar.participantsEmpty')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {participants.map((peer) => (
              <div
                key={peer.participantId}
                className="rounded-2xl border border-stone/15 bg-off-white p-4 dark:border-dark-border dark:bg-near-black"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-mono text-sm font-bold text-ink dark:text-off-white">
                        {peer.participantId}
                      </p>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          peer.deviceCategory === 'normal_bluetooth'
                            ? 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                            : 'bg-blue-500/15 text-blue-600 dark:text-blue-300'
                        }`}
                      >
                        {peer.deviceCategory === 'normal_bluetooth'
                          ? t('ui.radarNormalBluetooth', 'Normal Bluetooth')
                          : t('ui.radarSurakshakUser', 'Surakshak User')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone dark:text-dark-text-secondary">
                      {peer.transport === 'wifi_aware'
                        ? t('radar.directTransportWifiAware')
                        : t('radar.directTransportBle')}{' '}
                      • {peer.signalRssi} dBm ({peer.signalStrengthLabel})
                      {peer.approxMeters !== null
                        ? ` • ${t('radar.approxDistance', { meters: peer.approxMeters })}`
                        : ''}{' '}
                      • {t('radar.hopCount', { count: peer.hopCount })} •{' '}
                      {new Date(peer.lastSeenAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      peerDeliveryStates?.[peer.participantId] === 'acknowledged'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : peerDeliveryStates?.[peer.participantId] === 'failed'
                          ? 'bg-error-red/15 text-error-red'
                          : peer.connectionStatus === 'connected'
                            ? 'bg-forest-green/15 text-forest-green'
                            : peer.connectionStatus === 'declined'
                              ? 'bg-error-red/15 text-error-red'
                              : 'bg-saffron/15 text-saffron'
                    }`}
                  >
                    {peerDeliveryStates?.[peer.participantId]
                      ? peerDeliveryStates[peer.participantId]!.toUpperCase()
                      : peer.connectionStatus === 'connected'
                        ? t('radar.consentTrusted')
                        : peer.connectionStatus === 'declined'
                          ? t('radar.consentBlocked')
                          : t('radar.consentPending')}
                  </span>
                </div>

                <div className="mt-3 flex gap-2">
                  {peer.deviceCategory === 'normal_bluetooth' ? (
                    <p className="text-[11px] text-stone dark:text-dark-text-secondary">
                      {t('ui.radarNormalBtNoMessaging', 'Anonymous nearby Bluetooth device — direct messaging is disabled.')}
                    </p>
                  ) : peer.connectionStatus === 'awaiting_consent' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onRespondConnection(peer.participantId, true)}
                        className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-shakti-purple px-3 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                        {t('radar.approvePeer')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondConnection(peer.participantId, false)}
                        className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-stone/20 px-3 py-2 text-xs font-bold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
                      >
                        {t('radar.ignorePeer')}
                      </button>
                    </>
                  ) : (
                    <div className="flex w-full gap-2">
                      {peer.connectionStatus !== 'connected' && (
                        <button
                          type="button"
                          onClick={() =>
                            peer.connectionStatus === 'requested'
                              ? onRespondConnection(peer.participantId, true)
                              : onRequestConnection(peer.participantId)
                          }
                          className="min-h-11 flex-1 rounded-xl bg-shakti-purple px-3 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          {peer.connectionStatus === 'requested'
                            ? t('radar.approvePeer')
                            : t('ui.connectPeer')}
                        </button>
                      )}
                      {onSendDirectAlert && (
                        <button
                          type="button"
                          onClick={() => onSendDirectAlert(peer.participantId)}
                          className="min-h-11 flex-1 rounded-xl bg-error-red px-3 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          {t('ui.sendMsgLocation')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
