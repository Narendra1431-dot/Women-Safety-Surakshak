import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG } from '@/constants/config';

interface SOSButtonProps {
  tapCount: number;
  onTap: () => void;
  onInstantTrigger?: () => void;
  isActive: boolean;
}

export function SOSButton({
  tapCount,
  onTap,
  onInstantTrigger,
  isActive,
}: SOSButtonProps): React.JSX.Element {
  const { t } = useTranslation();
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const progressPct = Math.min(100, (tapCount / APP_CONFIG.SOS_TAP_COUNT) * 100);

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute h-48 w-48 rounded-full bg-primary-red/15 animate-ping"
          style={{ animationDuration: isActive ? '0.9s' : '2.4s' }}
        />
        <span
          aria-hidden="true"
          className="absolute h-44 w-44 rounded-full border-4 border-primary-red/25"
        />
        {tapCount > 0 && (
          <svg
            aria-hidden="true"
            className="absolute h-44 w-44 -rotate-90 pointer-events-none"
            viewBox="0 0 100 100"
          >
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="#D4380D"
              strokeWidth="4"
              strokeDasharray={289}
              strokeDashoffset={289 - (289 * progressPct) / 100}
              strokeLinecap="round"
            />
          </svg>
        )}
        <button
          type="button"
          onClick={onTap}
          data-testid="sos-button"
          aria-label={t('home.sos')}
          className="relative z-10 flex h-36 w-36 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#FF4D2E] to-primary-red text-white shadow-xl shadow-primary-red/35 transition-transform active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-red/40 cursor-pointer select-none"
        >
          <span className="text-4xl font-extrabold tracking-wider">{t('home.sos')}</span>
          <span className="mt-1 text-xs font-medium text-white/90">
            {tapCount === 0
              ? '3× TAP'
              : `${tapCount} / ${APP_CONFIG.SOS_TAP_COUNT}`}
          </span>
        </button>
      </div>
      {onInstantTrigger && (
        <button
          type="button"
          onClick={onInstantTrigger}
          className="mt-3 text-xs font-semibold text-primary-red underline underline-offset-2 hover:text-error-red cursor-pointer"
        >
          {t('home.triggerSos')}
        </button>
      )}
    </div>
  );
}
