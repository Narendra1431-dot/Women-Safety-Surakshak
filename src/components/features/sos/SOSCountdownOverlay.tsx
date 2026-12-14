import { AlertTriangle, PhoneCall, ShieldAlert, X } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { PRIMARY_EMERGENCY_NUMBER } from '@/constants/emergency-numbers';
import { useSOSStore } from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';
import { maskPhone, placeCall } from '@/utils/phone.utils';

interface SOSCountdownOverlayProps {
  onCancel: () => void;
  onSendNow: () => void;
}

export function SOSCountdownOverlay({
  onCancel,
  onSendNow,
}: SOSCountdownOverlayProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const isActive = useSOSStore((s) => s.isActive);
  const countdown = useSOSStore((s) => s.countdown);
  const isSending = useSOSStore((s) => s.isSending);
  const triggerMethod = useSOSStore((s) => s.triggerMethod);
  const contacts = useUserStore((s) => s.emergencyContacts).filter((c) => !c.isPredefined);
  const primaryContact = contacts.find((c) => c.isPrimary) ?? contacts[0];

  if (!isActive) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('home.sosActivated')}
      data-testid="sos-countdown-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-error-red/95 px-5 text-white backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/20 bg-black/30 p-7 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/15">
          <ShieldAlert className="h-9 w-9 text-white" />
        </div>

        <h2 className="text-2xl font-bold tracking-tight">
          {isSending ? t('home.sosSending') : t('home.sosActivated')}
        </h2>

        {triggerMethod && (
          <p className="mt-1 text-xs uppercase tracking-widest text-white/75">
            Trigger: {triggerMethod.replace('_', ' ')}
          </p>
        )}

        <div className="my-6 flex flex-col items-center">
          <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-white/60 bg-white/10 text-5xl font-black tabular-nums">
            {isSending ? '…' : countdown}
          </div>
          <p className="mt-3 text-sm text-white/90">
            {isSending
              ? t('home.sosSending')
              : t('home.sosCountdown', { count: countdown })}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {!isSending && (
            <>
              <button
                type="button"
                onClick={onSendNow}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3.5 text-base font-bold text-error-red shadow-lg transition hover:bg-off-white cursor-pointer"
              >
                <AlertTriangle className="h-5 w-5" />
                {t('home.triggerSos')} Now
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-white/70 bg-transparent py-3 text-base font-semibold text-white transition hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
                {t('home.sosCancel')}
              </button>
            </>
          )}
          {primaryContact && (
            <button
              type="button"
              onClick={() => void placeCall(primaryContact.phone)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-black/40 py-2.5 text-sm font-medium text-white/95 hover:bg-black/60 cursor-pointer"
            >
              <PhoneCall className="h-4 w-4" />
              Call {primaryContact.name} ({maskPhone(primaryContact.phone)})
            </button>
          )}
          <button
            type="button"
            onClick={() => void placeCall(PRIMARY_EMERGENCY_NUMBER)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-black/40 py-2.5 text-sm font-medium text-white/90 hover:bg-black/60 cursor-pointer"
          >
            <PhoneCall className="h-4 w-4" />
            Call {PRIMARY_EMERGENCY_NUMBER} directly
          </button>
        </div>
      </div>
    </div>
  );
}
