import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Flame,
  Hospital,
  MapPinOff,
  Navigation,
  ShieldAlert,
  Siren,
  X,
} from 'lucide-react';
import React from 'react';
import type { AutomationNotification } from '@/services/automation/automation.engine';
import { useAutomationStore } from '@/stores/automation.store';

interface AutomationPopupStackProps {
  onAction: (notif: AutomationNotification, actionKind: 'primary' | 'secondary') => void;
}

function iconForNotification(type: AutomationNotification['type']): React.JSX.Element {
  switch (type) {
    case 'sos_status':
      return <Siren className="h-4 w-4 text-error-red" />;
    case 'five_min_stop_alert':
      return <ShieldAlert className="h-4 w-4 text-saffron" />;
    case 'unsafe_zone_warning':
      return <AlertTriangle className="h-4 w-4 text-saffron" />;
    case 'nearby_police':
      return <ShieldAlert className="h-4 w-4 text-[#1D4ED8]" />;
    case 'nearby_hospital':
      return <Hospital className="h-4 w-4 text-[#059669]" />;
    case 'nearby_fire_station':
      return <Flame className="h-4 w-4 text-primary-red" />;
    case 'gps_lost':
      return <MapPinOff className="h-4 w-4 text-error-red" />;
    case 'gps_restored':
    case 'journey_completed':
      return <CheckCircle2 className="h-4 w-4 text-forest-green" />;
    case 'journey_started':
      return <Navigation className="h-4 w-4 text-shakti-purple" />;
    default:
      return <Bell className="h-4 w-4 text-shakti-purple" />;
  }
}

export function AutomationPopupStack({
  onAction,
}: AutomationPopupStackProps): React.JSX.Element | null {
  const notifications = useAutomationStore((s) => s.notifications);
  const dismissNotification = useAutomationStore((s) => s.dismissNotification);

  if (notifications.length === 0) return null;

  // Show top 2 non-blocking popups so screen is never obstructed
  const visible = notifications.slice(0, 2);

  return (
    <div
      aria-live="polite"
      data-testid="automation-popup-stack"
      className="pointer-events-none fixed left-0 right-0 top-3 z-40 mx-auto flex max-w-2xl flex-col gap-2 px-4"
    >
      {visible.map((n) => (
        <div
          key={n.id}
          role="status"
          className={`pointer-events-auto rounded-2xl border bg-white/95 p-3 shadow-lg backdrop-blur-md transition-all dark:bg-charcoal/95 ${
            n.priority === 'critical'
              ? 'border-error-red/50'
              : n.priority === 'high'
                ? 'border-saffron/50'
                : 'border-stone/20 dark:border-dark-border'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-off-white dark:bg-near-black">
                {iconForNotification(n.type)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-extrabold text-ink dark:text-off-white">{n.title}</p>
                  {n.distanceLabel && (
                    <span className="rounded bg-stone/10 px-1.5 py-0.5 text-[10px] font-semibold text-stone dark:text-dark-text-secondary">
                      {n.distanceLabel}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-stone dark:text-dark-text-secondary">
                  {n.message}
                </p>
                {(n.primaryActionLabel || n.secondaryActionLabel) && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {n.primaryActionLabel && (
                      <button
                        type="button"
                        onClick={() => onAction(n, 'primary')}
                        className="rounded-lg bg-shakti-purple px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        {n.primaryActionLabel}
                      </button>
                    )}
                    {n.secondaryActionLabel && (
                      <button
                        type="button"
                        onClick={() => onAction(n, 'secondary')}
                        className="rounded-lg border border-stone/25 px-2.5 py-1 text-[11px] font-semibold text-ink dark:border-dark-border dark:text-off-white cursor-pointer"
                      >
                        {n.secondaryActionLabel}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissNotification(n.id)}
              aria-label="Dismiss notification"
              className="rounded-full p-1 text-stone hover:bg-black/5 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
