import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG } from '@/constants/config';
import type { SOSActivationGesture } from '@/types/emergency.types';

interface SOSButtonProps {
  tapCount: number;
  onTap: () => void;
  onInstantTrigger?: () => void;
  onLongPressTrigger?: () => void;
  isActive: boolean;
  isLocked?: boolean;
  gesture?: SOSActivationGesture;
}

const LONG_PRESS_MS = 1200;

export function SOSButton({
  tapCount,
  onTap,
  onInstantTrigger,
  onLongPressTrigger,
  isActive,
  isLocked = false,
  gesture = 'triple_tap',
}: SOSButtonProps): React.JSX.Element {
  const { t } = useTranslation();
  const holdTimerRef = useRef<number | null>(null);
  const holdTickRef = useRef<number | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);

  const clearHold = (): void => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdTickRef.current !== null) {
      window.clearInterval(holdTickRef.current);
      holdTickRef.current = null;
    }
    setHoldProgress(0);
  };

  useEffect(() => {
    return () => clearHold();
  }, []);

  const handlePointerDown = (): void => {
    if (gesture !== 'long_press' || isLocked || isActive) return;
    const startedAt = Date.now();
    holdTickRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setHoldProgress(Math.min(100, (elapsed / LONG_PRESS_MS) * 100));
    }, 50);
    holdTimerRef.current = window.setTimeout(() => {
      clearHold();
      if (onLongPressTrigger) {
        onLongPressTrigger();
      } else if (onInstantTrigger) {
        onInstantTrigger();
      }
    }, LONG_PRESS_MS);
  };

  const handleClick = (): void => {
    if (isLocked || isActive) return;
    if (gesture === 'instant') {
      onInstantTrigger?.();
      return;
    }
    if (gesture === 'triple_tap') {
      onTap();
    }
  };

  const progressPct =
    gesture === 'long_press'
      ? holdProgress
      : Math.min(100, (tapCount / APP_CONFIG.SOS_TAP_COUNT) * 100);

  const subLabel = isLocked
    ? 'COOLDOWN'
    : gesture === 'long_press'
      ? holdProgress > 0
        ? `${Math.round(holdProgress)}%`
        : 'HOLD 1.2s'
      : gesture === 'instant'
        ? '1× TAP'
        : tapCount === 0
          ? '3× TAP'
          : `${tapCount} / ${APP_CONFIG.SOS_TAP_COUNT}`;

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
        {progressPct > 0 && (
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
          onClick={handleClick}
          onPointerDown={handlePointerDown}
          onPointerUp={clearHold}
          onPointerLeave={clearHold}
          onPointerCancel={clearHold}
          disabled={isLocked}
          data-testid="sos-button"
          aria-label={t('home.sos')}
          className={`relative z-10 flex h-36 w-36 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#FF4D2E] to-primary-red text-white shadow-xl shadow-primary-red/35 transition-transform active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-red/40 select-none ${
            isLocked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <span className="text-4xl font-extrabold tracking-wider">{t('home.sos')}</span>
          <span className="mt-1 text-xs font-medium text-white/90">{subLabel}</span>
        </button>
      </div>
      {onInstantTrigger && gesture !== 'instant' && !isLocked && (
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
