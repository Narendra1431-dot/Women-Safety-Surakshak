import { Bluetooth, Radio, Shield } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { RadarParticipant, RadarScanState } from '@/types/radar.types';

export interface RadarDisplayProps {
  scanState: RadarScanState;
  participants: RadarParticipant[];
  onSelectParticipant?: (participant: RadarParticipant) => void;
}

export function RadarDisplay({
  scanState,
  participants,
  onSelectParticipant,
}: RadarDisplayProps): React.JSX.Element {
  const { t } = useTranslation();
  const isScanning = scanState === 'scanning';

  return (
    <div className="flex flex-col items-center py-2">
      <div
        data-testid="radar-canvas"
        className="relative flex h-64 w-64 items-center justify-center overflow-hidden rounded-full border-2 border-indigo-500/80 bg-[#0B1120] shadow-[0_0_32px_rgba(114,46,209,0.28)]"
      >
        <svg
          viewBox="0 0 256 256"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ws-sweep-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(129, 140, 248, 0.55)" />
              <stop offset="100%" stopColor="rgba(114, 46, 209, 0)" />
            </linearGradient>
          </defs>
          <circle cx="128" cy="128" r="108" fill="none" stroke="rgba(99,102,241,0.32)" strokeWidth="1" />
          <circle cx="128" cy="128" r="76" fill="none" stroke="rgba(139,92,246,0.38)" strokeWidth="1" />
          <circle cx="128" cy="128" r="42" fill="none" stroke="rgba(56,189,248,0.45)" strokeWidth="1" />
          <line x1="0" y1="128" x2="256" y2="128" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
          <line x1="128" y1="0" x2="128" y2="256" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
        </svg>

        {/* 360° rotating sweep wedge when actively scanning */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity ${
            isScanning ? 'opacity-100 animate-spin' : 'opacity-25'
          }`}
          style={isScanning ? { animationDuration: '2.8s' } : undefined}
        >
          <div className="h-full w-0.5 bg-gradient-to-b from-indigo-400 via-indigo-400/20 to-transparent" />
        </div>

        {/* Real discovered blips: Grey for Normal Bluetooth, Green/Blue Shield for verified Surakshak Users */}
        {participants.map((peer) => {
          const rad = (peer.bearingDegrees * Math.PI) / 180;
          const normalized = Math.max(0.28, Math.min(0.86, (-peer.signalRssi - 40) / 60));
          const x = 50 + Math.cos(rad) * normalized * 45;
          const y = 50 + Math.sin(rad) * normalized * 45;
          const isNormalBt = peer.deviceCategory === 'normal_bluetooth';
          const connected = peer.connectionStatus === 'connected';
          return (
            <button
              key={peer.participantId}
              type="button"
              onClick={() => onSelectParticipant?.(peer)}
              data-testid={`radar-blip-${peer.participantId}`}
              data-device-category={peer.deviceCategory ?? 'surakshak_user'}
              aria-label={`Participant ${peer.participantId}`}
              style={{ left: `${x}%`, top: `${y}%` }}
              className={`absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[10px] font-bold text-white shadow cursor-pointer ${
                isNormalBt
                  ? 'border-slate-300 bg-slate-500'
                  : connected
                    ? 'border-white bg-forest-green'
                    : 'border-white bg-blue-600'
              }`}
              title={`${peer.participantId} (${peer.signalRssi} dBm)`}
            >
              {isNormalBt ? <Bluetooth className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
            </button>
          );
        })}

        {/* Center hub */}
        <div className="relative z-10 flex h-11 w-11 items-center justify-center rounded-full border-2 border-purple-300 bg-shakti-purple text-white shadow-lg">
          <Radio className="h-5 w-5" />
        </div>
      </div>

      <p className="mt-3 text-xs font-semibold text-ink dark:text-off-white">
        {isScanning ? t('radar.scanningActive') : t('radar.scanningIdle')}
      </p>
      <p className="mt-0.5 text-center text-[10px] text-stone dark:text-dark-text-secondary">
        {t('ui.radarProximityDisclaimer', 'Proximity rings are RSSI-based estimates, not exact compass directions or GPS.')}
      </p>
      {participants.length === 0 && (
        <p className="mt-1 text-center text-xs text-stone dark:text-dark-text-secondary">
          {t('radar.noNearbyUsers')}
        </p>
      )}
    </div>
  );
}
