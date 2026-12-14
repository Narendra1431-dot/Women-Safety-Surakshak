import {
  AlertTriangle,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Minus,
  Navigation,
  PhoneCall,
  Plus,
  Radar,
  RefreshCw,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG } from '@/constants/config';
import {
  HELP_CATEGORIES,
  HELP_CATEGORY_COLORS,
  HELP_CATEGORY_LABEL_KEY,
  PIN_HEX,
  UNSAFE_AREA_CATEGORIES,
  UNSAFE_CATEGORY_LABEL_KEY,
} from '@/constants/map';
import {
  buildDirectionsUrl,
  fetchRealNearbyHelpPlaces,
  requestFreshLocation,
} from '@/services/location.service';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useRadarStore } from '@/stores/radar.store';
import { useSafetyStore } from '@/stores/safety.store';
import type {
  HelpCategory,
  NearbyPlace,
  UnsafeArea,
  UnsafeAreaCategory,
} from '@/types/location.types';
import { formatTimestamp, toMillis } from '@/utils/date.utils';
import { getDistanceKm, getLocationUrl } from '@/utils/location.utils';
import { placeCall } from '@/utils/phone.utils';

interface MapScreenProps {
  defaultOpenHelp?: boolean;
  onOpenRadar?: () => void;
}

const MIN_ZOOM = 13;
const MAX_ZOOM = 17;
const DEFAULT_ZOOM = 15;

function latLonToTile(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const latRad = (lat * Math.PI) / 180;
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { x, y };
}

function formatDistanceLabel(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

export function MapScreen({
  defaultOpenHelp = false,
  onOpenRadar,
}: MapScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.womenSafetyUser?.userId ?? 'guest_viewer');
  const currentLocation = useLocationStore((s) => s.currentLocation);
  const locationSource = useLocationStore((s) => s.locationSource);
  const gpsStatus = useLocationStore((s) => s.gpsStatus);
  const gpsError = useLocationStore((s) => s.gpsError);
  const setCurrentLocation = useLocationStore((s) => s.setCurrentLocation);
  const setGpsStatus = useLocationStore((s) => s.setGpsStatus);

  const radarScanning = useRadarStore((s) => s.scanState === 'scanning');
  const unsafeAreas = useSafetyStore((s) => s.unsafeAreas);
  const reportUnsafeArea = useSafetyStore((s) => s.reportUnsafeArea);
  const voteUnsafeArea = useSafetyStore((s) => s.voteUnsafeArea);

  const [viewMode, setViewMode] = useState<'unsafe' | 'help'>(defaultOpenHelp ? 'help' : 'unsafe');
  const [helpCategory, setHelpCategory] = useState<HelpCategory | 'all'>('all');
  const [selectedArea, setSelectedArea] = useState<UnsafeArea | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<UnsafeAreaCategory>('poorly_lit');

  // Interactive pan & zoom state (Radar button stays fixed outside map canvas)
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  // Real OpenStreetMap Overpass API nearby emergency services state
  const [nearbyAllPlaces, setNearbyAllPlaces] = useState<NearbyPlace[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [refreshingGps, setRefreshingGps] = useState(false);

  const refreshGps = useCallback(async (): Promise<void> => {
    setRefreshingGps(true);
    setGpsStatus('acquiring');
    const result = await requestFreshLocation();
    if (result.location) {
      setCurrentLocation(result.location, result.source);
    } else {
      setGpsStatus(result.status, result.error);
    }
    setRefreshingGps(false);
  }, [setCurrentLocation, setGpsStatus]);

  const loadNearbyHelp = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      if (!currentLocation) {
        setNearbyAllPlaces([]);
        return;
      }
      setNearbyLoading(true);
      setNearbyError(null);
      try {
        const places = await fetchRealNearbyHelpPlaces(
          currentLocation.latitude,
          currentLocation.longitude,
          signal,
        );
        if (!signal?.aborted) {
          setNearbyAllPlaces(places);
        }
      } catch (err) {
        if (signal?.aborted) return;
        setNearbyError(
          err instanceof Error
            ? err.message
            : t('location.nearbyHelpError'),
        );
      } finally {
        if (!signal?.aborted) {
          setNearbyLoading(false);
        }
      }
    },
    [currentLocation, t],
  );

  useEffect(() => {
    if (viewMode !== 'help' || !currentLocation) return;
    const controller = new AbortController();
    void loadNearbyHelp(controller.signal);
    return () => controller.abort();
  }, [currentLocation, loadNearbyHelp, viewMode]);

  const nearbyPlaces = useMemo(() => {
    if (helpCategory === 'all') return nearbyAllPlaces;
    return nearbyAllPlaces.filter((p) => p.category === helpCategory);
  }, [helpCategory, nearbyAllPlaces]);

  const handleRecenterMap = (): void => {
    setPanOffset({ x: 0, y: 0 });
    void refreshGps();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: panOffset.x,
      origY: panOffset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragStartRef.current) return;
    const dx = Math.max(-140, Math.min(140, dragStartRef.current.origX + (e.clientX - dragStartRef.current.x)));
    const dy = Math.max(-90, Math.min(90, dragStartRef.current.origY + (e.clientY - dragStartRef.current.y)));
    setPanOffset({ x: dx, y: dy });
  };

  const handlePointerUp = (): void => {
    dragStartRef.current = null;
  };

  const handleSubmitArea = (e: React.FormEvent): void => {
    e.preventDefault();
    if (title.trim().length < 3 || !currentLocation) return;
    reportUnsafeArea({
      reportedBy: userId,
      latitude: currentLocation.latitude,
      longitude: currentLocation.longitude,
      title,
      description,
      category,
    });
    setTitle('');
    setDescription('');
    setReportModalOpen(false);
  };

  // Visual reference center for projecting pins onto the map viewport (uses real GPS when available)
  const mapReferenceCenter = useMemo(
    () =>
      currentLocation
        ? { latitude: currentLocation.latitude, longitude: currentLocation.longitude }
        : unsafeAreas[0]
          ? { latitude: unsafeAreas[0].latitude, longitude: unsafeAreas[0].longitude }
          : { latitude: APP_CONFIG.MAP_FALLBACK_LATITUDE, longitude: APP_CONFIG.MAP_FALLBACK_LONGITUDE },
    [currentLocation, unsafeAreas],
  );

  const centerTile = useMemo(
    () => latLonToTile(mapReferenceCenter.latitude, mapReferenceCenter.longitude, zoom),
    [mapReferenceCenter.latitude, mapReferenceCenter.longitude, zoom],
  );

  const pinScale = 1600 * Math.pow(2, zoom - DEFAULT_ZOOM);

  const gpsStatusSummary = useMemo(() => {
    if (currentLocation) {
      const sourceLabel =
        locationSource === 'last_known' ? t('radar.gpsLastKnown') : t('radar.gpsLive');
      const acc =
        currentLocation.accuracy !== undefined ? ` (±${Math.round(currentLocation.accuracy)} m)` : '';
      return `${sourceLabel}: ${currentLocation.latitude.toFixed(4)}, ${currentLocation.longitude.toFixed(4)}${acc}`;
    }
    switch (gpsStatus) {
      case 'permission_denied':
        return t('radar.gpsPermissionDenied');
      case 'disabled':
        return t('radar.gpsDisabled');
      case 'unavailable':
        return gpsError || t('radar.gpsUnavailable');
      default:
        return t('radar.gpsAcquiring');
    }
  }, [currentLocation, gpsError, gpsStatus, locationSource, t]);

  return (
    <div className="space-y-4 pb-6">
      {/* Fixed Header with Top-Right Safety Radar Icon */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
            {viewMode === 'help' ? t('home.nearbyHelp') : t('map.title')}
          </h1>
          <p
            data-testid="map-gps-status"
            className={`mt-0.5 text-xs font-medium tabular-nums ${
              currentLocation
                ? 'text-forest-green dark:text-emerald-400'
                : gpsStatus === 'permission_denied' || gpsStatus === 'disabled'
                  ? 'text-error-red'
                  : 'text-stone dark:text-dark-text-secondary'
            }`}
          >
            {gpsStatusSummary}
          </p>
        </div>

        {/* Fixed Top-Right Safety Radar Button (never moves when map is dragged/zoomed) */}
        <button
          type="button"
          onClick={() => onOpenRadar?.()}
          aria-label={t('radar.accessibilityLabel')}
          data-testid="map-radar-button"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-indigo-400/80 bg-[#312E81] text-white shadow-[0_0_18px_rgba(114,46,209,0.5)] transition hover:scale-105 cursor-pointer"
        >
          {radarScanning && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-indigo-400 animate-ping opacity-60"
            />
          )}
          <Radar className="h-5 w-5" />
        </button>
      </div>

      {/* Action Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-stone/20 bg-white p-1 dark:border-dark-border dark:bg-charcoal">
            <button
              type="button"
              onClick={() => setViewMode('unsafe')}
              className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                viewMode === 'unsafe'
                  ? 'bg-primary-red text-white'
                  : 'text-stone dark:text-dark-text-secondary'
              }`}
            >
              Unsafe Zones ({unsafeAreas.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('help')}
              className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                viewMode === 'help'
                  ? 'bg-[#0D9488] text-white'
                  : 'text-stone dark:text-dark-text-secondary'
              }`}
            >
              {t('home.nearbyHelp')}
            </button>
          </div>

          <button
            type="button"
            onClick={handleRecenterMap}
            data-testid="recenter-map-button"
            aria-label={t('radar.recenterMap')}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-shakti-purple/30 bg-shakti-purple/10 px-3 py-2 text-xs font-bold text-shakti-purple transition hover:bg-shakti-purple/15 dark:text-purple-300 cursor-pointer"
          >
            {refreshingGps ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Crosshair className="h-4 w-4" />
            )}
            {t('radar.recenterMap')}
          </button>
        </div>

        <button
          type="button"
          disabled={!currentLocation}
          onClick={() => setReportModalOpen(true)}
          title={!currentLocation ? t('errors.locationPermissionDenied') : t('map.reportArea')}
          className="flex min-h-11 items-center gap-1 rounded-xl bg-primary-red px-3.5 py-2 text-xs font-bold text-white shadow disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {t('map.reportArea')}
        </button>
      </div>

      {/* Interactive Pan/Zoom Map Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative h-64 w-full touch-none select-none overflow-hidden rounded-3xl border border-stone/15 bg-[#0f172a] text-white shadow-inner"
      >
        <div
          style={{ transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0)` }}
          className="absolute inset-0 transition-transform duration-75"
        >
          {/* OpenStreetMap slippy center tiles (only when real location is known) */}
          {currentLocation && (
            <img
              src={`https://tile.openstreetmap.org/${zoom}/${centerTile.x}/${centerTile.y}.png`}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45 contrast-125"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0f172a]/70 via-[#1e293b]/60 to-[#0f172a]/75"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, #64748b 1px, transparent 1px), linear-gradient(to bottom, #64748b 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />

          {/* Real User GPS Marker (only rendered when live/last-known GPS exists) */}
          {currentLocation && (
            <div
              data-testid="user-location-marker"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              title={`${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`}
            >
              <span className="h-4 w-4 rounded-full bg-sky-400 ring-4 ring-sky-400/35" />
              <span className="mt-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold">
                You
              </span>
            </div>
          )}

          {/* Unsafe Area Pins */}
          {viewMode === 'unsafe' &&
            unsafeAreas.map((area, idx) => {
              const dLat = (area.latitude - mapReferenceCenter.latitude) * pinScale;
              const dLng = (area.longitude - mapReferenceCenter.longitude) * pinScale;
              const x = Math.max(10, Math.min(90, 50 + dLng + (idx % 2 === 0 ? -3 : 3)));
              const y = Math.max(14, Math.min(86, 50 - dLat));
              const hex = PIN_HEX[area.pinColor];
              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => setSelectedArea(area)}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer"
                  title={area.title}
                >
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-lg transition group-hover:scale-110"
                    style={{
                      backgroundColor: `${hex}33`,
                      borderColor: hex,
                    }}
                  >
                    <AlertTriangle className="h-4 w-4" style={{ color: hex }} />
                  </span>
                </button>
              );
            })}

          {/* Real Nearby Help Pins */}
          {viewMode === 'help' &&
            currentLocation &&
            nearbyPlaces.map((place) => {
              const dLat = (place.latitude - currentLocation.latitude) * pinScale;
              const dLng = (place.longitude - currentLocation.longitude) * pinScale;
              const x = Math.max(10, Math.min(90, 50 + dLng));
              const y = Math.max(14, Math.min(86, 50 - dLat));
              const color = place.category ? HELP_CATEGORY_COLORS[place.category] : '#1890FF';
              return (
                <a
                  key={place.id}
                  href={buildDirectionsUrl(place.latitude, place.longitude)}
                  target="_blank"
                  rel="noreferrer"
                  style={{ left: `${x}%`, top: `${y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow"
                  title={`${place.name} (${formatDistanceLabel(place.distanceKm)})`}
                >
                  <span
                    className="h-full w-full rounded-full flex items-center justify-center text-[10px] font-bold"
                    style={{ backgroundColor: color }}
                  >
                    <MapPin className="h-3.5 w-3.5 text-white" />
                  </span>
                </a>
              );
            })}
        </div>

        {/* Zoom Controls */}
        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
            aria-label="Zoom in"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/85 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
            aria-label="Zoom out"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/85 cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        {/* GPS Unavailable Notice Overlay when permission denied/disabled */}
        {!currentLocation && (
          <div className="absolute inset-x-4 top-3 mr-12 rounded-xl bg-black/75 px-3 py-2 text-xs text-amber-200">
            {gpsStatusSummary}
          </div>
        )}

        {/* Legend */}
        <div className="absolute bottom-3 left-3 flex items-center gap-3 rounded-xl bg-black/70 px-3 py-1.5 text-[11px] backdrop-blur-xs">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-primary-red" />
            Verified Unsafe
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-saffron" />
            Pending Review
          </span>
        </div>
      </div>

      {/* Selected Area Detail */}
      {selectedArea && (
        <div className="rounded-2xl border border-primary-red/30 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-charcoal">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span
                className="inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase text-white"
                style={{ backgroundColor: PIN_HEX[selectedArea.pinColor] }}
              >
                {t(UNSAFE_CATEGORY_LABEL_KEY[selectedArea.category])} · {selectedArea.status}
              </span>
              <h3 className="mt-1.5 text-base font-bold text-ink dark:text-off-white">
                {selectedArea.title}
              </h3>
              <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                {selectedArea.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedArea(null)}
              className="rounded-full p-1 text-stone hover:bg-off-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-stone/10 pt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => voteUnsafeArea(selectedArea.id, userId, 'up')}
                className="flex items-center gap-1 rounded-lg bg-off-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-primary-red/10 dark:bg-near-black dark:text-off-white cursor-pointer"
              >
                <ThumbsUp className="h-3.5 w-3.5" /> {selectedArea.upvotes}
              </button>
              <button
                type="button"
                onClick={() => voteUnsafeArea(selectedArea.id, userId, 'down')}
                className="flex items-center gap-1 rounded-lg bg-off-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-stone/15 dark:bg-near-black dark:text-off-white cursor-pointer"
              >
                <ThumbsDown className="h-3.5 w-3.5" /> {selectedArea.downvotes}
              </button>
            </div>
            <a
              href={getLocationUrl(selectedArea.latitude, selectedArea.longitude)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-xs font-semibold text-shakti-purple hover:underline"
            >
              Google Maps <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* List Section */}
      {viewMode === 'unsafe' ? (
        <div className="space-y-2.5">
          {unsafeAreas.map((area) => {
            const distLabel = currentLocation
              ? `${getDistanceKm(
                  currentLocation.latitude,
                  currentLocation.longitude,
                  area.latitude,
                  area.longitude,
                ).toFixed(1)} km away · `
              : '';
            const millis = toMillis(area.createdAt) ?? Date.now();
            return (
              <div
                key={area.id}
                onClick={() => setSelectedArea(area)}
                className="flex items-start justify-between gap-3 rounded-2xl border border-stone/15 bg-white p-4 transition hover:border-primary-red/40 dark:border-dark-border dark:bg-charcoal cursor-pointer"
              >
                <div className="flex items-start gap-3">
                  <span
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: PIN_HEX[area.pinColor] }}
                  >
                    <ShieldAlert className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink dark:text-off-white">{area.title}</p>
                    <p className="mt-0.5 text-xs text-stone dark:text-dark-text-secondary">
                      {area.description}
                    </p>
                    <p className="mt-1.5 text-[11px] font-medium text-stone dark:text-dark-text-secondary tabular-nums">
                      {t(UNSAFE_CATEGORY_LABEL_KEY[area.category])} · {distLabel}
                      {formatTimestamp(new Date(millis))}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-off-white px-2 py-1 text-xs font-bold text-ink dark:bg-near-black dark:text-off-white tabular-nums">
                  ▲ {area.upvotes}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setHelpCategory('all')}
              className={`min-h-9 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                helpCategory === 'all'
                  ? 'bg-shakti-purple text-white'
                  : 'bg-white text-stone border border-stone/20 dark:bg-charcoal dark:border-dark-border dark:text-dark-text-secondary'
              }`}
            >
              All
            </button>
            {HELP_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setHelpCategory(cat)}
                className={`min-h-9 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  helpCategory === cat
                    ? 'bg-shakti-purple text-white'
                    : 'bg-white text-stone border border-stone/20 dark:bg-charcoal dark:border-dark-border dark:text-dark-text-secondary'
                }`}
              >
                {t(HELP_CATEGORY_LABEL_KEY[cat])}
              </button>
            ))}
          </div>

          {!currentLocation ? (
            <div className="rounded-2xl border border-stone/20 bg-white p-5 text-center dark:border-dark-border dark:bg-charcoal">
              <p className="text-sm font-bold text-ink dark:text-off-white">{gpsStatusSummary}</p>
              <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                {t('errors.locationServicesOff')}
              </p>
              <button
                type="button"
                onClick={() => void refreshGps()}
                className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-shakti-purple px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                {t('radar.refreshGps')}
              </button>
            </div>
          ) : nearbyLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-stone/15 bg-white p-6 text-xs font-semibold text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin text-shakti-purple" />
              {t('location.findingHelp')}
            </div>
          ) : nearbyError ? (
            <div className="rounded-2xl border border-error-red/30 bg-white p-5 text-center dark:border-dark-border dark:bg-charcoal">
              <p className="text-xs font-semibold text-error-red">{nearbyError}</p>
              <button
                type="button"
                onClick={() => void loadNearbyHelp()}
                className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-shakti-purple px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                {t('common.retry')}
              </button>
            </div>
          ) : nearbyPlaces.length === 0 ? (
            <div className="rounded-2xl border border-stone/15 bg-white p-6 text-center text-xs text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary">
              {t('location.noPlacesFound')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {nearbyPlaces.map((place) => (
                <div
                  key={place.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold text-ink dark:text-off-white">
                        {place.name}
                      </p>
                      {place.isOpen && (
                        <span className="shrink-0 text-[11px] font-bold text-forest-green">
                          24x7
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-stone dark:text-dark-text-secondary tabular-nums">
                      {place.address} · {formatDistanceLabel(place.distanceKm)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {place.phoneNumber && (
                      <button
                        type="button"
                        onClick={() => void placeCall(place.phoneNumber!)}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-red/10 text-primary-red hover:bg-primary-red/20 cursor-pointer"
                        title={`Call ${place.phoneNumber}`}
                        aria-label={`Call ${place.name}`}
                      >
                        <PhoneCall className="h-4 w-4" />
                      </button>
                    )}
                    <a
                      href={buildDirectionsUrl(place.latitude, place.longitude)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-shakti-purple/10 text-shakti-purple hover:bg-shakti-purple/20"
                      title={t('location.directions')}
                      aria-label={`Directions to ${place.name}`}
                    >
                      <Navigation className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Report Unsafe Area Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={handleSubmitArea}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl dark:bg-charcoal"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-ink dark:text-off-white">
                {t('map.reportArea')}
              </h3>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="rounded-full p-1 text-stone cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {currentLocation && (
              <p className="text-xs text-stone dark:text-dark-text-secondary tabular-nums">
                {t('map.reportUsesCurrentLocation')} ({currentLocation.latitude.toFixed(4)},{' '}
                {currentLocation.longitude.toFixed(4)})
              </p>
            )}

            <div>
              <label className="text-xs font-semibold text-stone dark:text-dark-text-secondary">
                Category
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {UNSAFE_AREA_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      category === cat
                        ? 'border-primary-red bg-primary-red/10 text-primary-red'
                        : 'border-stone/20 text-stone dark:border-dark-border dark:text-dark-text-secondary'
                    }`}
                  >
                    {t(UNSAFE_CATEGORY_LABEL_KEY[cat])}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone dark:text-dark-text-secondary">
                Location Title
              </label>
              <input
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dark lane behind bus stop"
                className="mt-1 w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-stone dark:text-dark-text-secondary">
                Details
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe lighting, visibility, or hazard..."
                className="mt-1 w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-primary-red py-3 text-sm font-bold text-white cursor-pointer"
            >
              Submit Unsafe Pin
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
