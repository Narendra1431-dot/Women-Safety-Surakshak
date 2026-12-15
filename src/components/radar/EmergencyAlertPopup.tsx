import { CheckCircle2, MapPin, MessageCircle, ShieldAlert, X } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { IncomingSosAlertEvent } from '@/services/radar/radar-sync.service';

interface EmergencyAlertPopupProps {
  alert: IncomingSosAlertEvent | null;
  acknowledgedByMe: boolean;
  onViewLocation: (alert: IncomingSosAlertEvent) => void;
  onSendMessage: (alert: IncomingSosAlertEvent) => void;
  onAcknowledge: (alert: IncomingSosAlertEvent) => void;
  onDismiss: (sosEventId: string) => void;
}

export function EmergencyAlertPopup({
  alert,
  acknowledgedByMe,
  onViewLocation,
  onSendMessage,
  onAcknowledge,
  onDismiss,
}: EmergencyAlertPopupProps): React.JSX.Element | null {
  const { t, i18n } = useTranslation();

  if (!alert) return null;

  const localizedText =
    (alert.localizedMessages && alert.localizedMessages[i18n.language]) || alert.message;
  const hasLocation =
    typeof alert.latitude === 'number' &&
    Number.isFinite(alert.latitude) &&
    typeof alert.longitude === 'number' &&
    Number.isFinite(alert.longitude);

  const locationStatusLabel =
    alert.locationStatus === 'fresh'
      ? t('radarComm.liveLocation', 'Live Location')
      : alert.locationStatus === 'last_known'
        ? t('radarComm.lastKnownLocation', 'Last Known Location')
        : t('radar.gpsUnavailable', 'GPS Unavailable');

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="emergency-alert-popup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-3xl border-2 border-error-red bg-white p-5 shadow-2xl dark:bg-charcoal">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-error-red/15 text-error-red">
              <ShieldAlert className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-error-red">
                {t('radarComm.emergencyAlert', 'Emergency Alert')}
              </h2>
              <p className="text-xs font-semibold text-ink dark:text-off-white">
                {alert.senderName} • {new Date(alert.createdAt).toLocaleTimeString()}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="emergency-popup-dismiss"
            onClick={() => onDismiss(alert.id)}
            aria-label={t('common.close')}
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone hover:bg-off-white dark:hover:bg-near-black cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 whitespace-pre-line rounded-2xl bg-error-red/5 p-3 text-xs leading-relaxed text-ink dark:bg-near-black dark:text-off-white">
          {localizedText}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-stone dark:text-dark-text-secondary">
          <span className="inline-flex items-center gap-1 rounded-lg bg-off-white px-2.5 py-1 font-semibold dark:bg-near-black">
            <MapPin className="h-3.5 w-3.5 text-shakti-purple" />
            {locationStatusLabel}
            {hasLocation && alert.accuracy !== null ? ` (±${Math.round(alert.accuracy)}m)` : ''}
          </span>
          {alert.batteryPercent !== null && (
            <span className="rounded-lg bg-off-white px-2.5 py-1 font-semibold dark:bg-near-black">
              {alert.batteryPercent}%{alert.isCharging ? ' ⚡' : ''}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {hasLocation && (
            <button
              type="button"
              data-testid="emergency-popup-view-location"
              onClick={() => onViewLocation(alert)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-shakti-purple px-3 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              <MapPin className="h-4 w-4" />
              {t('radarComm.viewLocation', 'View Location')}
            </button>
          )}
          <button
            type="button"
            data-testid="emergency-popup-send-message"
            onClick={() => onSendMessage(alert)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-shakti-purple/30 bg-shakti-purple/10 px-3 py-2.5 text-xs font-bold text-shakti-purple cursor-pointer"
          >
            <MessageCircle className="h-4 w-4" />
            {t('radarComm.sendMessage', 'Send Message')}
          </button>
          <button
            type="button"
            data-testid="emergency-popup-acknowledge"
            disabled={acknowledgedByMe}
            onClick={() => onAcknowledge(alert)}
            className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-forest-green px-3 py-3 text-xs font-bold text-white disabled:opacity-65 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            {acknowledgedByMe
              ? t('radarComm.alertAcknowledged', 'Alert Acknowledged')
              : t('radarComm.iCanHelp', 'I Can Help')}
          </button>
        </div>
      </div>
    </div>
  );
}
