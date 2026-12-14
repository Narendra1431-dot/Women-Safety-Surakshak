import { Bluetooth, Cloud, CloudOff, Wifi } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { MeshTransportStatus } from '@/types/radar.types';

export interface RadarStatusProps {
  bluetoothStatus: MeshTransportStatus;
  wifiAwareStatus: MeshTransportStatus;
  internetConnected: boolean;
  nearbyCount: number;
  directCount: number;
  relayCount: number;
  onlineCount: number;
}

function transportStatusLabel(
  status: MeshTransportStatus,
  t: (key: string) => string,
): { label: string; toneClass: string } {
  switch (status) {
    case 'active':
      return { label: t('radar.statusActive'), toneClass: 'text-forest-green' };
    case 'ready':
    case 'starting':
      return { label: t('radar.statusReady'), toneClass: 'text-shakti-purple' };
    case 'disabled':
      return { label: t('radar.statusDisabled'), toneClass: 'text-saffron' };
    case 'permission_denied':
      return { label: t('radar.statusPermissionRequired'), toneClass: 'text-error-red' };
    default:
      return {
        label: t('radar.statusUnsupported'),
        toneClass: 'text-stone dark:text-dark-text-secondary',
      };
  }
}

export function RadarStatus({
  bluetoothStatus,
  wifiAwareStatus,
  internetConnected,
  nearbyCount,
  directCount,
  relayCount,
  onlineCount,
}: RadarStatusProps): React.JSX.Element {
  const { t } = useTranslation();
  const bleMeta = transportStatusLabel(bluetoothStatus, t);
  const wifiMeta = transportStatusLabel(wifiAwareStatus, t);

  return (
    <div className="space-y-3">
      {/* Connectivity Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-stone/15 bg-white p-3 dark:border-dark-border dark:bg-charcoal">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink dark:text-off-white">
            <Bluetooth className="h-4 w-4 text-shakti-purple" />
            <span>{t('radar.bluetoothStatus')}</span>
          </div>
          <p className={`mt-1 text-xs font-bold ${bleMeta.toneClass}`}>{bleMeta.label}</p>
        </div>

        <div className="rounded-2xl border border-stone/15 bg-white p-3 dark:border-dark-border dark:bg-charcoal">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink dark:text-off-white">
            <Wifi className="h-4 w-4 text-[#1890FF]" />
            <span>{t('radar.wifiAwareStatus')}</span>
          </div>
          <p className={`mt-1 text-xs font-bold ${wifiMeta.toneClass}`}>{wifiMeta.label}</p>
        </div>

        <div className="rounded-2xl border border-stone/15 bg-white p-3 dark:border-dark-border dark:bg-charcoal">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink dark:text-off-white">
            {internetConnected ? (
              <Cloud className="h-4 w-4 text-forest-green" />
            ) : (
              <CloudOff className="h-4 w-4 text-stone" />
            )}
            <span>{t('radar.internetStatus')}</span>
          </div>
          <p
            className={`mt-1 text-xs font-bold ${
              internetConnected
                ? 'text-forest-green'
                : 'text-stone dark:text-dark-text-secondary'
            }`}
          >
            {internetConnected ? t('radar.statusOnline') : t('radar.statusOffline')}
          </p>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: t('radar.nearbyCountLabel'), value: nearbyCount, testId: 'radar-nearby-count' },
          { label: t('radar.directCountLabel'), value: directCount, testId: 'radar-direct-count' },
          { label: t('radar.relayCountLabel'), value: relayCount, testId: 'radar-relay-count' },
          { label: t('radar.onlineCountLabel'), value: onlineCount, testId: 'radar-online-count' },
        ].map((metric) => (
          <div
            key={metric.testId}
            className="flex flex-col items-center rounded-2xl border border-stone/15 bg-white px-2 py-3 text-center dark:border-dark-border dark:bg-charcoal"
          >
            <span
              data-testid={metric.testId}
              className="text-lg font-extrabold tabular-nums text-ink dark:text-off-white"
            >
              {metric.value}
            </span>
            <span className="mt-0.5 text-[11px] font-medium text-stone dark:text-dark-text-secondary">
              {metric.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
