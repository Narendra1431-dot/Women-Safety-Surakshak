import { Phone, PhoneIncoming, PhoneOff, Volume2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FAKE_CALL_DELAY_OPTIONS_SECONDS } from '@/constants/config';
import { formatSecondsAsClock } from '@/utils/date.utils';

interface FakeCallSchedulerProps {
  visible: boolean;
  onSchedule: (callerName: string, delaySeconds: number) => void;
  onClose: () => void;
}

export function FakeCallScheduler({
  visible,
  onSchedule,
  onClose,
}: FakeCallSchedulerProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [callerName, setCallerName] = useState('Maa');
  const [delaySeconds, setDelaySeconds] = useState<number>(0);

  if (!visible) return null;

  const labelForDelay = (secs: number): string => {
    if (secs === 0) return t('emergency.now');
    if (secs === 60) return t('emergency.minutesShort', { count: 1 });
    return t('emergency.minutesShort', { count: 5 });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl dark:bg-charcoal dark:text-off-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PhoneIncoming className="h-5 w-5 text-[#059669]" />
            <h3 className="text-lg font-bold">{t('emergency.fakeCall')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-full p-1.5 text-stone hover:bg-off-white dark:text-dark-text-secondary dark:hover:bg-dark-border cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              {t('emergency.callerName')}
            </label>
            <input
              type="text"
              value={callerName}
              onChange={(e) => setCallerName(e.target.value)}
              placeholder={t('emergency.callerNameDefault')}
              className="mt-1.5 w-full rounded-xl border border-stone/25 bg-off-white px-3.5 py-2.5 text-sm text-ink focus:border-shakti-purple focus:outline-none dark:border-dark-border dark:bg-near-black dark:text-off-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              {t('emergency.callDelay')}
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {FAKE_CALL_DELAY_OPTIONS_SECONDS.map((secs) => {
                const selected = delaySeconds === secs;
                return (
                  <button
                    key={secs}
                    type="button"
                    onClick={() => setDelaySeconds(secs)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'border-[#059669] bg-[#059669]/10 text-[#059669]'
                        : 'border-stone/20 text-stone hover:bg-off-white dark:border-dark-border dark:text-dark-text-secondary'
                    }`}
                  >
                    {labelForDelay(secs)}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onSchedule(callerName.trim() || t('emergency.callerNameDefault'), delaySeconds);
              onClose();
            }}
            className="w-full rounded-xl bg-[#059669] py-3 text-sm font-bold text-white shadow hover:bg-[#047857] cursor-pointer"
          >
            {delaySeconds === 0 ? 'Ring Immediately' : t('emergency.scheduleCall')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface IncomingCallOverlayProps {
  visible: boolean;
  callerName: string;
  onAnswer: () => void;
  onDecline: () => void;
}

export function IncomingCallOverlay({
  visible,
  callerName,
  onAnswer,
  onDecline,
}: IncomingCallOverlayProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [answered, setAnswered] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!visible) {
      setAnswered(false);
      setElapsed(0);
      return;
    }
    if (!answered) return;
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [visible, answered]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="incoming-call-overlay"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-b from-[#111827] via-[#0f172a] to-black px-6 py-14 text-white"
    >
      <div className="text-center">
        <p className="text-xs font-medium uppercase tracking-widest text-emerald-400">
          {answered ? t('emergency.inCall') : t('emergency.incomingCall')}
        </p>
        <div className="mx-auto mt-6 flex h-24 w-24 items-center justify-center rounded-full bg-white/10 text-3xl font-bold ring-4 ring-white/15">
          {callerName.slice(0, 1).toUpperCase()}
        </div>
        <h2 className="mt-5 text-3xl font-bold">{callerName}</h2>
        <p className="mt-2 text-sm text-white/70 tabular-nums">
          {answered ? formatSecondsAsClock(elapsed) : '+91 98765 43210'}
        </p>
      </div>

      {answered ? (
        <div className="flex flex-col items-center gap-6">
          <div className="flex items-center gap-3 rounded-full bg-white/10 px-4 py-2 text-xs text-white/80">
            <Volume2 className="h-4 w-4 text-emerald-400" />
            Speaker Active
          </div>
          <button
            type="button"
            onClick={onDecline}
            aria-label={t('emergency.endCall')}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-error-red text-white shadow-lg cursor-pointer"
          >
            <PhoneOff className="h-7 w-7" />
          </button>
        </div>
      ) : (
        <div className="flex w-full max-w-xs items-center justify-around">
          <button
            type="button"
            onClick={onDecline}
            className="flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-error-red text-white shadow-lg">
              <PhoneOff className="h-7 w-7" />
            </span>
            <span className="text-xs text-white/80">{t('emergency.decline')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAnswered(true);
              onAnswer();
            }}
            className="flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#059669] text-white shadow-lg animate-bounce">
              <Phone className="h-7 w-7" />
            </span>
            <span className="text-xs text-white/80">{t('emergency.answer')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
