import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSafetyStore } from '@/stores/safety.store';
import { formatSecondsAsClock } from '@/utils/date.utils';

interface CheckInReminderModalProps {
  onSafe: () => void;
  onHelp: () => void;
  onCancel: () => void;
}

export function CheckInReminderModal({
  onSafe,
  onHelp,
  onCancel,
}: CheckInReminderModalProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const checkInState = useSafetyStore((s) => s.checkInState);
  const activeReminderId = useSafetyStore((s) => s.activeReminderId);
  const checkInReminders = useSafetyStore((s) => s.checkInReminders);
  const checkInMissedCount = useSafetyStore((s) => s.checkInMissedCount);
  const checkInConfig = useSafetyStore((s) => s.checkInConfig);
  const nextRepeatReminderAt = useSafetyStore((s) => s.nextRepeatReminderAt);

  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (checkInState !== 'reminder_pending') return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [checkInState]);

  if (checkInState !== 'reminder_pending' || !activeReminderId) {
    return null;
  }

  const activeReminder = checkInReminders.find((r) => r.id === activeReminderId);
  const secondsToRepeat = nextRepeatReminderAt
    ? Math.max(0, Math.ceil((nextRepeatReminderAt - now) / 1000))
    : 0;

  const reasonLabel =
    activeReminder?.reason === 'stationary_5min'
      ? 'No movement detected for 5 minutes.'
      : activeReminder?.reason === 'repeat_reminder'
        ? `Repeat check-in reminder (Missed: ${checkInMissedCount}).`
        : 'Scheduled Safe Check-In time reached.';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-reminder-title"
      data-testid="checkin-reminder-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-stone/20 bg-white p-6 shadow-2xl dark:border-dark-border dark:bg-charcoal">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0284C7]/15 text-[#0284C7]">
          <ShieldAlert className="h-7 w-7" />
        </div>

        <h2
          id="checkin-reminder-title"
          className="text-center text-xl font-extrabold text-ink dark:text-off-white"
        >
          {t('ui.safeCheckinReminder')}
        </h2>
        <p className="mt-1.5 text-center text-xs font-medium text-stone dark:text-dark-text-secondary">
          {reasonLabel}
        </p>

        <div className="mt-4 rounded-2xl bg-off-white p-3 text-center dark:bg-near-black">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
            {t('ui.nextReminderIn')}
          </p>
          <p className="mt-0.5 font-mono text-2xl font-black text-ink tabular-nums dark:text-off-white">
            {formatSecondsAsClock(secondsToRepeat)}
          </p>
          <p className="mt-1 text-[11px] text-stone dark:text-dark-text-secondary">
            {checkInConfig.autoEscalateConsent
              ? `Auto-escalation enabled after ${checkInConfig.maxMissedReminders} missed reminders.`
              : 'Auto-escalation is OFF (no alerts sent without your tap).'}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onSafe}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest-green py-3.5 text-sm font-extrabold text-white shadow cursor-pointer"
          >
            <CheckCircle2 className="h-5 w-5" />
            I AM SAFE
          </button>
          <button
            type="button"
            onClick={onHelp}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-error-red py-3.5 text-sm font-extrabold text-white shadow cursor-pointer"
          >
            <AlertTriangle className="h-5 w-5" />
            I NEED HELP
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone/25 py-3 text-sm font-semibold text-stone hover:bg-off-white dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
          >
            <X className="h-4 w-4" />
            CANCEL / NOT NOW
          </button>
        </div>
      </div>
    </div>
  );
}
