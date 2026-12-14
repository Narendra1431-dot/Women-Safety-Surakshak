import { AlertTriangle } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { MeshAckStatus, MeshEmergencyRecord } from '@/types/radar.types';

export interface EmergencyAlertButtonProps {
  message: string;
  onChangeMessage: (text: string) => void;
  onSendAlert: () => void;
  onCancelAlert: () => void;
  activeAlert: MeshEmergencyRecord | null;
}

function ackBadgeMeta(
  status: MeshAckStatus,
  t: (key: string) => string,
): { label: string; badgeClass: string } {
  switch (status) {
    case 'delivered':
      return {
        label: t('radar.ackDelivered'),
        badgeClass: 'bg-forest-green/15 text-forest-green',
      };
    case 'pending':
      return {
        label: t('radar.ackPending'),
        badgeClass: 'bg-saffron/15 text-saffron',
      };
    case 'no_peer_ack':
      return {
        label: t('radar.ackNoPeerAck'),
        badgeClass: 'bg-error-red/15 text-error-red',
      };
    case 'cancelled':
      return {
        label: t('radar.alertCancelled'),
        badgeClass: 'bg-stone/15 text-stone dark:text-dark-text-secondary',
      };
    default:
      return {
        label: t('radar.ackFailed'),
        badgeClass: 'bg-error-red/15 text-error-red',
      };
  }
}

export function EmergencyAlertButton({
  message,
  onChangeMessage,
  onSendAlert,
  onCancelAlert,
  activeAlert,
}: EmergencyAlertButtonProps): React.JSX.Element {
  const { t } = useTranslation();

  const isCancelable =
    activeAlert !== null &&
    (activeAlert.ackStatus === 'pending' || activeAlert.ackStatus === 'delivered');

  const statusMeta = activeAlert ? ackBadgeMeta(activeAlert.ackStatus, t) : null;

  return (
    <div className="space-y-3 rounded-3xl border border-primary-red/30 bg-white p-4 dark:border-dark-border dark:bg-charcoal">
      <div>
        <label
          htmlFor="radar-alert-message"
          className="text-xs font-bold text-ink dark:text-off-white"
        >
          {t('radar.customAlertLabel')}
        </label>
        <textarea
          id="radar-alert-message"
          rows={3}
          value={message}
          onChange={(e) => onChangeMessage(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm text-ink dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />
      </div>

      {activeAlert !== null && statusMeta !== null && (
        <div
          data-testid="radar-alert-status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-off-white px-3 py-2.5 dark:bg-near-black"
        >
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${statusMeta.badgeClass}`}>
            {statusMeta.label}
          </span>
          <span className="text-xs font-medium text-stone dark:text-dark-text-secondary">
            {activeAlert.ackStatus === 'cancelled'
              ? t('radar.alertCancelled')
              : activeAlert.onlineDispatched && activeAlert.smsRecipientsSent > 0
                ? t('radar.alertStatusOnline', { contacts: activeAlert.smsRecipientsSent })
                : activeAlert.dispatchedPeers > 0
                  ? t('radar.alertStatusSentOffline', { count: activeAlert.dispatchedPeers })
                  : t('radar.alertStatusNoRoute')}
          </span>
        </div>
      )}

      <div className="space-y-2">
        <button
          type="button"
          onClick={onSendAlert}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-error-red px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:opacity-95 cursor-pointer"
        >
          <AlertTriangle className="h-5 w-5" />
          {t('radar.sendEmergencyAlert')}
        </button>

        {isCancelable && (
          <button
            type="button"
            onClick={onCancelAlert}
            className="min-h-11 w-full rounded-2xl border border-stone/25 px-4 py-2.5 text-xs font-bold text-ink hover:bg-off-white dark:border-dark-border dark:text-off-white dark:hover:bg-near-black cursor-pointer"
          >
            {t('radar.cancelAlert')}
          </button>
        )}
      </div>
    </div>
  );
}
