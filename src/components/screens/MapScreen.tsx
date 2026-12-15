import {
  AlertTriangle,
  Ambulance,
  Bookmark,
  Bus,
  Compass,
  Croissant,
  Cross,
  Crosshair,
  ExternalLink,
  Flame,
  Fuel,
  Heart,
  HeartHandshake,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  PhoneCall,
  Pill,
  Plus,
  Radar,
  RefreshCw,
  RotateCw,
  Search,
  Shield,
  ShieldAlert,
  ShoppingBag,
  ShoppingCart,
  Stethoscope,
  Store,
  ThumbsDown,
  ThumbsUp,
  Utensils,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG } from '@/constants/config';
import { PREDEFINED_EMERGENCY_NUMBERS } from '@/constants/emergency-numbers';
import {
  HELP_CATEGORIES,
  HELP_CATEGORY_COLORS,
  HELP_CATEGORY_LABEL_KEY,
  PIN_HEX,
  UNSAFE_AREA_CATEGORIES,
  UNSAFE_CATEGORY_LABEL_KEY,
} from '@/constants/map';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { evaluateRouteDeviation } from '@/services/automation/automation.engine';
import {
  buildDirectionsUrl,
  clearNearbyHelpCache,
  type DestinationSearchResult,
  fetchRealNearbyHelpPlaces,
  fetchRouteSummary,
  getCachedNearbyHelpPlaces,
  getLastNearbyHelpMeta,
  requestFreshLocation,
  type RouteSummary,
  searchDestinations,
} from '@/services/location.service';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useRadarStore } from '@/stores/radar.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';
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

const MIN_ZOOM = 10;
const MAX_ZOOM = 18;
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

function renderCategoryIcon(category: HelpCategory | undefined, className = 'h-3.5 w-3.5'): React.JSX.Element {
  switch (category) {
    case 'police':
      return <Shield className={className} />;
    case 'hospital':
    case 'government_hospital':
    case 'private_hospital':
      return <Cross className={className} />;
    case 'clinic':
      return <Stethoscope className={className} />;
    case 'fire_station':
      return <Flame className={className} />;
    case 'pharmacy':
      return <Pill className={className} />;
    case 'medical_shop':
      return <ShoppingBag className={className} />;
    case 'ambulance':
      return <Ambulance className={className} />;
    case 'women_help_centre':
      return <HeartHandshake className={className} />;
    case 'emergency_support':
      return <Heart className={className} />;
    case 'grocery':
      return <ShoppingCart className={className} />;
    case 'shop':
      return <Store className={className} />;
    case 'bakery':
      return <Croissant className={className} />;
    case 'restaurant':
      return <Utensils className={className} />;
    case 'petrol_station':
      return <Fuel className={className} />;
    case 'public_transport':
      return <Bus className={className} />;
    default:
      return <MapPin className={className} />;
  }
}

const RADIUS_OPTIONS_KM = [2, 5, 10, 15, 20] as const;
const SAVED_PLACES_STORAGE_KEY = 'ws_saved_nearby_places';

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

  // Interactive pan, zoom, rotation, layers, full-screen & route state
  type MapLayer = 'normal' | 'satellite' | 'traffic' | 'hybrid' | 'terrain';
  const [mapLayer, setMapLayer] = useState<MapLayer>('normal');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const pinchDistRef = useRef<number | null>(null);

  // Destination search & route display state
  const [destQuery, setDestQuery] = useState('');
  const [destResults, setDestResults] = useState<DestinationSearchResult[]>([]);
  const [destSearching, setDestSearching] = useState(false);
  const [selectedDest, setSelectedDest] = useState<DestinationSearchResult | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeOrigin, setRouteOrigin] = useState<{ latitude: number; longitude: number } | null>(null);

  // Real emergency services state
  const [nearbyAllPlaces, setNearbyAllPlaces] = useState<NearbyPlace[]>([]);
  const [nearbySearch, setNearbySearch] = useState('');
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [nearbyLastUpdatedAt, setNearbyLastUpdatedAt] = useState<number | null>(null);
  const [nearbyIsCached, setNearbyIsCached] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<NearbyPlace | null>(null);
  const [nearbyVisibleCount, setNearbyVisibleCount] = useState(25);
  const [savedPlaceIds, setSavedPlaceIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_PLACES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  });
  const [refreshingGps, setRefreshingGps] = useState(false);
  const autoGpsRequestedRef = useRef(false);
  const nearbyRadiusMeters = useSafetySettingsStore((s) => s.nearbyHelpRadiusMeters);
  const updateSafetySettings = useSafetySettingsStore((s) => s.updateSettings);

  const toggleSavedPlace = useCallback((placeId: string) => {
    setSavedPlaceIds((prev) => {
      const next = prev.includes(placeId) ? prev.filter((id) => id !== placeId) : [...prev, placeId];
      try {
        localStorage.setItem(SAVED_PLACES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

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
      // Cache-first immediate rendering (<50ms) when cached nearby places exist
      const cached = getCachedNearbyHelpPlaces(
        currentLocation.latitude,
        currentLocation.longitude,
        nearbyRadiusMeters,
      );
      if (cached && !signal?.aborted) {
        setNearbyAllPlaces(cached.places);
        setNearbyIsCached(true);
        setNearbyLastUpdatedAt(cached.retrievedAt);
      }

      setNearbyLoading(true);
      setNearbyError(null);
      try {
        const places = await fetchRealNearbyHelpPlaces(
          currentLocation.latitude,
          currentLocation.longitude,
          signal,
          nearbyRadiusMeters,
          (partialPlaces) => {
            if (!signal?.aborted && partialPlaces.length > 0) {
              setNearbyAllPlaces(partialPlaces);
              setNearbyIsCached(false);
              setNearbyLastUpdatedAt(Date.now());
            }
          },
        );
        if (!signal?.aborted) {
          const meta = getLastNearbyHelpMeta();
          setNearbyAllPlaces(places);
          setNearbyIsCached(meta.cached);
          setNearbyLastUpdatedAt(meta.retrievedAt ?? Date.now());
        }
      } catch (err) {
        if (signal?.aborted) return;
        const msg = err instanceof Error ? err.message : '';
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setNearbyError(t('ui.nearbyErrorOffline', 'No internet connection. Connect to Wi-Fi or mobile data and try again.'));
        } else if (msg.includes('429')) {
          setNearbyError(t('ui.nearbyErrorRateLimited', 'Location provider is temporarily busy (rate limited). Please try again in a moment.'));
        } else {
          setNearbyError(t('ui.nearbyErrorUnavailable', 'Unable to load nearby locations right now. Please try again.'));
        }
      } finally {
        if (!signal?.aborted) {
          setNearbyLoading(false);
        }
      }
    },
    [currentLocation, nearbyRadiusMeters],
  );

  useEffect(() => {
    if (viewMode !== 'help') return;
    if (!currentLocation) {
      if (!autoGpsRequestedRef.current && gpsStatus !== 'permission_denied') {
        autoGpsRequestedRef.current = true;
        void refreshGps();
      }
      return;
    }
    const controller = new AbortController();
    void loadNearbyHelp(controller.signal);
    return () => controller.abort();
  }, [currentLocation, gpsStatus, loadNearbyHelp, refreshGps, viewMode]);

  useEffect(() => {
    setNearbyVisibleCount(25);
  }, [helpCategory, nearbySearch, currentLocation]);

  const nearbyPlaces = useMemo(() => {
    const q = nearbySearch.trim().toLowerCase();
    return nearbyAllPlaces
      .filter((p) => {
        if (helpCategory !== 'all' && p.category !== helpCategory) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.address.toLowerCase().includes(q) ||
          (p.category ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [helpCategory, nearbyAllPlaces, nearbySearch]);

  const handleDestinationSearch = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (destQuery.trim().length < 3) return;
    setDestSearching(true);
    try {
      const results = await searchDestinations(
        destQuery,
        currentLocation?.latitude,
        currentLocation?.longitude,
      );
      setDestResults(results);
    } catch {
      setDestResults([]);
    } finally {
      setDestSearching(false);
    }
  };

  const handleSelectDestination = async (dest: DestinationSearchResult): Promise<void> => {
    setSelectedDest(dest);
    setDestResults([]);
    if (!currentLocation) return;
    const origin = { latitude: currentLocation.latitude, longitude: currentLocation.longitude };
    setRouteOrigin(origin);
    const summary = await fetchRouteSummary(origin, {
      latitude: dest.latitude,
      longitude: dest.longitude,
    });
    setRouteSummary(summary);
  };

  const routeDeviation = useMemo(
    () =>
      evaluateRouteDeviation(
        routeOrigin,
        selectedDest ? { latitude: selectedDest.latitude, longitude: selectedDest.longitude } : null,
        currentLocation,
      ),
    [currentLocation, routeOrigin, selectedDest],
  );

  const handleRecenterMap = (): void => {
    setPanOffset({ x: 0, y: 0 });
    setRotationDeg(0);
    void refreshGps();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>): void => {
    if (e.touches.length === 2) {
      const dx = e.touches[0]!.clientX - e.touches[1]!.clientX;
      const dy = e.touches[0]!.clientY - e.touches[1]!.clientY;
      pinchDistRef.current = Math.hypot(dx, dy);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>): void => {
    if (e.touches.length === 2 && pinchDistRef.current !== null) {
      const dx = e.touches[0]!.clientX - e.touches[1]!.clientX;
      const dy = e.touches[0]!.clientY - e.touches[1]!.clientY;
      const dist = Math.hypot(dx, dy);
      if (dist - pinchDistRef.current > 24) {
        setZoom((z) => Math.min(MAX_ZOOM, z + 1));
        pinchDistRef.current = dist;
      } else if (pinchDistRef.current - dist > 24) {
        setZoom((z) => Math.max(MIN_ZOOM, z - 1));
        pinchDistRef.current = dist;
      }
    }
  };

  const handleTouchEnd = (): void => {
    pinchDistRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    if (e.deltaY < 0) {
      setZoom((z) => Math.min(MAX_ZOOM, z + 1));
    } else if (e.deltaY > 0) {
      setZoom((z) => Math.max(MIN_ZOOM, z - 1));
    }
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
            {viewMode === 'help' ? 'Surrounding Locations' : t('map.title')}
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

      {/* Destination Search & Route Planner */}
      <div className="space-y-2 rounded-2xl border border-stone/15 bg-white p-3 dark:border-dark-border dark:bg-charcoal">
        <form onSubmit={(e) => void handleDestinationSearch(e)} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone" />
            <input
              value={destQuery}
              onChange={(e) => setDestQuery(e.target.value)}
              placeholder="Search destination for route & ETA..."
              className="w-full rounded-xl border border-stone/20 bg-off-white pl-9 pr-3 py-2 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
            />
          </div>
          <button
            type="submit"
            disabled={destSearching}
            className="rounded-xl bg-shakti-purple px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {destSearching ? 'Searching...' : 'Route'}
          </button>
        </form>

        {destResults.length > 0 && (
          <div className="divide-y divide-stone/10 rounded-xl border border-stone/15 bg-off-white dark:bg-near-black">
            {destResults.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => void handleSelectDestination(d)}
                className="block w-full px-3 py-2 text-left text-xs hover:bg-shakti-purple/10 cursor-pointer"
              >
                {d.name}
              </button>
            ))}
          </div>
        )}

        {selectedDest && routeSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-shakti-purple/10 px-3 py-2 text-xs">
            <div>
              <p className="font-bold text-ink dark:text-off-white">
                {routeSummary.distanceKm} km • ~{routeSummary.etaMinutes} min ETA
              </p>
              <p className="text-[11px] text-stone dark:text-dark-text-secondary truncate max-w-[260px]">
                To: {selectedDest.name}
              </p>
              {routeDeviation.deviated && (
                <p className="text-[11px] font-bold text-error-red">
                  Route deviation detected (~{routeDeviation.deviationMeters} m off planned path)
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedDest(null);
                setRouteSummary(null);
                setRouteOrigin(null);
              }}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-stone hover:bg-black/5 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Map Layer Selector */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone mr-1">
          <Layers className="h-3.5 w-3.5" />
          Layer:
        </span>
        {(['normal', 'satellite', 'traffic', 'hybrid', 'terrain'] as const).map((layer) => (
          <button
            key={layer}
            type="button"
            onClick={() => setMapLayer(layer)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
              mapLayer === layer
                ? 'bg-shakti-purple text-white'
                : 'bg-white text-stone border border-stone/20 dark:bg-charcoal dark:border-dark-border dark:text-dark-text-secondary'
            }`}
          >
            {layer}
          </button>
        ))}
      </div>

      {mapLayer === 'traffic' && (
        <p className="rounded-xl bg-saffron/15 px-3 py-2 text-[11px] font-medium text-saffron">
          {t('ui.liveTrafficNote')}
        </p>
      )}

      {/* Interactive Pan/Zoom/Rotate Map Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
        data-testid="map-viewport"
        className={`relative w-full touch-none select-none overflow-hidden rounded-3xl border border-stone/15 bg-[#1e293b] text-white shadow-inner ${
          isFullscreen ? 'h-[65vh]' : 'h-72'
        }`}
      >
        <div
          style={{
            transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) rotate(${rotationDeg}deg)`,
          }}
          className="absolute inset-0 transition-transform duration-75"
        >
          {/* 3x3 Multi-layer slippy tile grid */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 scale-150">
            {[-1, 0, 1].map((dy) =>
              [-1, 0, 1].map((dx) => {
                const tx = centerTile.x + dx;
                const ty = centerTile.y + dy;
                const tileUrl =
                  mapLayer === 'satellite' || mapLayer === 'hybrid'
                    ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`
                    : mapLayer === 'terrain'
                      ? `https://tile.opentopomap.org/${zoom}/${tx}/${ty}.png`
                      : `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`;
                return (
                  <img
                    key={`${mapLayer}_${zoom}_${tx}_${ty}`}
                    src={tileUrl}
                    alt={dx === 0 && dy === 0 ? `Map layer ${mapLayer}` : ''}
                    aria-hidden="true"
                    className="h-full w-full object-cover opacity-95"
                    onError={(e) => {
                      e.currentTarget.style.opacity = '0.15';
                    }}
                  />
                );
              }),
            )}
          </div>
          {mapLayer === 'hybrid' && (
            <img
              src={`https://tile.openstreetmap.org/${zoom}/${centerTile.x}/${centerTile.y}.png`}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 mix-blend-screen"
            />
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-black/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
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
              const isSelected = selectedPlace?.id === place.id;
              return (
                <button
                  key={place.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlace(place);
                  }}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow cursor-pointer transition-transform ${
                    isSelected ? 'scale-125 ring-4 ring-shakti-purple/80 z-10' : ''
                  }`}
                  title={`${place.name} (${formatDistanceLabel(place.distanceKm)})`}
                >
                  <span
                    className="h-full w-full rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                    style={{ backgroundColor: color }}
                  >
                    {renderCategoryIcon(place.category, 'h-3.5 w-3.5')}
                  </span>
                  {isSelected && (
                    <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-shakti-purple/50 bg-[#140f24]/95 px-2.5 py-1 text-[10px] font-bold text-white shadow-lg">
                      {place.name} · {formatDistanceLabel(place.distanceKm)}
                    </span>
                  )}
                </button>
              );
            })}
        </div>

        {/* Floating GPS Status Pill (bottom-left of map, matching reference) */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-[#140f24]/90 px-3 py-1 text-[11px] font-semibold text-white shadow-lg backdrop-blur-sm">
          <span
            className={`h-2 w-2 rounded-full ${
              currentLocation
                ? 'bg-emerald-400'
                : gpsStatus === 'permission_denied' || gpsStatus === 'disabled'
                  ? 'bg-error-red'
                  : 'bg-amber-400 animate-pulse'
            }`}
          />
          <span>
            {currentLocation
              ? refreshingGps
                ? t('ui.nearbyUpdatingGps', 'Updating current location')
                : t('ui.nearbyUsingGps', 'Using your current GPS')
              : gpsStatus === 'permission_denied'
                ? t('ui.nearbyRequestingGps', 'Requesting location permission')
                : t('ui.nearbyGpsUnavailable', 'GPS location unavailable')}
          </span>
        </div>

        {/* Zoom, Rotate, Compass & Fullscreen Controls */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="absolute right-3 top-3 z-20 flex flex-col gap-1"
        >
          <span
            data-testid="map-zoom-level"
            className="rounded-lg bg-black/75 px-1.5 py-0.5 text-center text-[10px] font-bold text-white"
          >
            {zoom}x
          </span>
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label="Toggle fullscreen map"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/85 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setRotationDeg((r) => (r + 30) % 360)}
            aria-label="Rotate map"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/85 cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRotationDeg(0)}
            aria-label="Compass reset north"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/85 cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5" style={{ transform: `rotate(${-rotationDeg}deg)` }} />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
            aria-label="Zoom in"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/85 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
            aria-label="Zoom out"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/85 cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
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
            {t('ui.verifiedUnsafe')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-saffron" />
            {t('ui.pendingReview')}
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
          <p className="rounded-xl bg-stone/10 px-3 py-2 text-[11px] text-stone dark:text-dark-text-secondary">
            {t('ui.unverifiedReportNote')}
          </p>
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
          {/* National Helplines (kept separate from facility phone numbers) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary-red/25 bg-primary-red/5 px-3 py-2 text-xs">
            <span className="font-bold text-primary-red">{t('ui.officialHelplinesLabel')}</span>
            <div className="flex flex-wrap gap-1.5">
              {PREDEFINED_EMERGENCY_NUMBERS.slice(0, 3).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => void placeCall(h.phone)}
                  className="rounded-lg bg-primary-red px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  {h.name}: {h.phone}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-shakti-purple/25 bg-white px-3.5 py-2.5 text-[11px] dark:bg-[#140f24]">
            <div>
              <p className="font-bold text-ink dark:text-off-white">
                {t('ui.nearbyLocationsTitle', 'Nearby Locations')} ({nearbyRadiusMeters / 1000} km)
              </p>
              <p className="text-[11px] text-stone dark:text-purple-200/75">
                {t('ui.nearbyLocationsSubtitle', 'Find police, hospitals, shops and more around you.')}
              </p>
              <p className="mt-0.5 text-[10px] text-stone dark:text-dark-text-secondary">
                {nearbyLastUpdatedAt
                  ? `${nearbyIsCached ? t('ui.nearbyCachedBadge', 'Cached') : t('ui.nearbyLiveBadge', 'Live')} • ${nearbyPlaces.length} results • ${formatTimestamp(new Date(nearbyLastUpdatedAt))}`
                  : t('ui.nearbyUsingGps', 'Using your current GPS')}
              </p>
              {currentLocation?.accuracy !== undefined && currentLocation.accuracy > 500 && (
                <p className="mt-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                  {t('ui.nearbyLowAccuracyNotice', { meters: Math.round(currentLocation.accuracy) })}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1" aria-label="Search radius">
              {RADIUS_OPTIONS_KM.map((km) => {
                const active = nearbyRadiusMeters === km * 1000;
                return (
                  <button
                    key={km}
                    type="button"
                    onClick={() =>
                      updateSafetySettings({
                        nearbyHelpRadiusMeters: (km * 1000) as 2000 | 5000 | 10000 | 15000 | 20000,
                      })
                    }
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                      active
                        ? 'bg-shakti-purple text-white'
                        : 'border border-shakti-purple/25 bg-off-white text-stone dark:bg-charcoal dark:text-purple-200'
                    }`}
                  >
                    {km}km
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone" />
              <input
                value={nearbySearch}
                onChange={(e) => setNearbySearch(e.target.value)}
                placeholder={t('ui.nearbySearchPlaceholder', 'Search emergency services...')}
                className="w-full rounded-xl border border-shakti-purple/25 bg-white pl-9 pr-3 py-2 text-xs dark:bg-[#140f24] dark:text-off-white"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                clearNearbyHelpCache();
                void loadNearbyHelp();
              }}
              className="rounded-xl border border-shakti-purple/25 bg-white px-3 py-2 text-xs font-semibold dark:bg-[#140f24] cursor-pointer"
            >
              {t('ui.nearbyRefresh', 'Refresh')}
            </button>
          </div>

          <div className="rounded-3xl border border-shakti-purple/25 bg-white p-3.5 shadow-lg dark:bg-[#160f2b]">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-shakti-purple/35" />
            <div className="flex items-center justify-between text-xs font-bold text-ink dark:text-off-white">
              <span>{t('ui.nearbyPlacesAllHeading', 'Nearby Places (All Categories)')}</span>
              <span className="text-[11px] font-semibold text-shakti-purple dark:text-purple-300">
                {t('ui.nearbyResultsWithin', { count: nearbyPlaces.length, km: nearbyRadiusMeters / 1000 })}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setHelpCategory('all')}
                className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                  helpCategory === 'all'
                    ? 'bg-gradient-to-r from-shakti-purple to-indigo-600 text-white shadow'
                    : 'bg-off-white text-stone border border-shakti-purple/20 dark:bg-[#1f163b] dark:text-purple-200/85'
                }`}
              >
                {t('ui.nearbyCategoryAll', 'All')}
              </button>
              {HELP_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setHelpCategory(cat)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                    helpCategory === cat
                      ? 'bg-gradient-to-r from-shakti-purple to-indigo-600 text-white shadow'
                      : 'bg-off-white text-stone border border-shakti-purple/20 dark:bg-[#1f163b] dark:text-purple-200/85'
                  }`}
                >
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white"
                    style={{ backgroundColor: HELP_CATEGORY_COLORS[cat] }}
                  >
                    {renderCategoryIcon(cat, 'h-3 w-3')}
                  </span>
                  <span className="truncate">{t(HELP_CATEGORY_LABEL_KEY[cat])}</span>
                </button>
              ))}
            </div>
          </div>

          {!currentLocation ? (
            <div className="rounded-2xl border border-shakti-purple/25 bg-white p-5 text-center dark:bg-[#140f24]">
              <p className="text-sm font-bold text-ink dark:text-off-white">{gpsStatusSummary}</p>
              <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                {gpsStatus === 'permission_denied'
                  ? 'Location permission is required to find nearby assistance.'
                  : 'Please enable location services.'}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void refreshGps()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-shakti-purple px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  {t('radar.refreshGps')}
                </button>
                {gpsStatus === 'permission_denied' && isAndroidNativeApp() && (
                  <button
                    type="button"
                    onClick={() => void SurakshakNative.openAppSettings()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-shakti-purple/40 px-4 py-2 text-xs font-bold text-shakti-purple dark:text-purple-300 cursor-pointer"
                  >
                    Open App Settings
                  </button>
                )}
              </div>
            </div>
          ) : nearbyLoading && nearbyPlaces.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-stone/15 bg-white p-6 text-xs font-semibold text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin text-shakti-purple" />
              {t('location.findingHelp')}
            </div>
          ) : nearbyError && nearbyPlaces.length === 0 ? (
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
            <div className="rounded-2xl border border-shakti-purple/25 bg-white p-6 text-center text-xs text-stone dark:bg-[#140f24] dark:text-dark-text-secondary">
              <p>{t('ui.nearbyNoResults', { km: nearbyRadiusMeters / 1000 })}</p>
              {nearbyRadiusMeters < 20000 && (
                <button
                  type="button"
                  onClick={() => updateSafetySettings({ nearbyHelpRadiusMeters: 20000 })}
                  className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-shakti-purple px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {t('ui.nearbyExpand20km', 'Expand Search to 20 km')}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedPlace && (
                <div
                  data-testid="selected-nearby-place"
                  className="rounded-2xl border border-shakti-purple/40 bg-shakti-purple/10 p-4 dark:bg-[#1b1330]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow"
                        style={{
                          backgroundColor: selectedPlace.category
                            ? HELP_CATEGORY_COLORS[selectedPlace.category]
                            : '#722ED1',
                        }}
                      >
                        {renderCategoryIcon(selectedPlace.category, 'h-5 w-5')}
                      </span>
                      <div>
                        <p className="text-sm font-extrabold text-ink dark:text-off-white">
                          {selectedPlace.name}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold text-shakti-purple dark:text-purple-300">
                          {selectedPlace.category ? t(HELP_CATEGORY_LABEL_KEY[selectedPlace.category]) : ''} ·{' '}
                          {formatDistanceLabel(selectedPlace.distanceKm)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPlace(null)}
                      aria-label={t('common.close')}
                      className="rounded-full p-1 text-stone hover:bg-white/60 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-ink dark:text-off-white">{selectedPlace.address}</p>
                  <p className="mt-1 font-mono text-[11px] text-stone dark:text-dark-text-secondary">
                    {selectedPlace.latitude.toFixed(5)}, {selectedPlace.longitude.toFixed(5)} (static map coordinates)
                  </p>
                  <p className="mt-1 font-mono text-xs font-semibold text-ink dark:text-purple-200">
                    {selectedPlace.phoneNumber
                      ? `${selectedPlace.phoneNumber}`
                      : t('ui.nearbyPhoneUnavailable', 'Phone number unavailable')}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedPlace.phoneNumber && (
                      <button
                        type="button"
                        onClick={() => void placeCall(selectedPlace.phoneNumber!)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary-red px-3 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <PhoneCall className="h-3.5 w-3.5" />
                        {selectedPlace.phoneNumber}
                      </button>
                    )}
                    <a
                      href={buildDirectionsUrl(
                        selectedPlace.latitude,
                        selectedPlace.longitude,
                        currentLocation?.latitude,
                        currentLocation?.longitude,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-shakti-purple to-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      {t('ui.nearbyGetDirectionsLive', 'GET DIRECTIONS (LIVE LOCATION)')}
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleSavedPlace(selectedPlace.id)}
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        savedPlaceIds.includes(selectedPlace.id)
                          ? 'border-shakti-purple bg-shakti-purple/20 text-shakti-purple dark:text-purple-200'
                          : 'border-shakti-purple/30 text-stone dark:text-purple-200'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      {savedPlaceIds.includes(selectedPlace.id)
                        ? t('ui.nearbySaved', 'SAVED')
                        : t('ui.nearbySave', 'SAVE')}
                    </button>
                  </div>
                </div>
              )}

              {nearbyPlaces.slice(0, nearbyVisibleCount).map((place) => {
                const isSaved = savedPlaceIds.includes(place.id);
                const catColor = place.category ? HELP_CATEGORY_COLORS[place.category] : '#722ED1';
                return (
                  <div
                    key={place.id}
                    onClick={() => setSelectedPlace(place)}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-shakti-purple/20 bg-white p-4 dark:bg-[#140f24] cursor-pointer hover:border-shakti-purple/45"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                        style={{ backgroundColor: catColor }}
                      >
                        {renderCategoryIcon(place.category, 'h-4 w-4')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-ink dark:text-off-white">
                            {place.name}
                          </p>
                          {place.category && (
                            <span className="shrink-0 rounded-md bg-off-white px-2 py-0.5 text-[10px] font-bold text-shakti-purple dark:bg-near-black dark:text-purple-300">
                              {t(HELP_CATEGORY_LABEL_KEY[place.category])}
                            </span>
                          )}
                          {place.isOpen && (
                            <span className="shrink-0 text-[11px] font-bold text-forest-green">
                              24x7
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-stone dark:text-purple-200/75 tabular-nums">
                          {place.address} · {formatDistanceLabel(place.distanceKm)}
                          {place.openingHoursText ? ` · ${place.openingHoursText}` : ''}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-stone/80 dark:text-dark-text-secondary">
                          {place.latitude.toFixed(5)}, {place.longitude.toFixed(5)}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] font-semibold text-stone dark:text-purple-200">
                          {place.phoneNumber
                            ? `Tel: ${place.phoneNumber}`
                            : t('ui.nearbyPhoneUnavailable', 'Phone number unavailable')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => toggleSavedPlace(place.id)}
                        aria-label={isSaved ? `Unsave ${place.name}` : `Save ${place.name}`}
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border cursor-pointer ${
                          isSaved
                            ? 'border-shakti-purple bg-shakti-purple/20 text-shakti-purple dark:text-purple-200'
                            : 'border-shakti-purple/20 text-stone dark:text-purple-300'
                        }`}
                      >
                        <Bookmark className="h-4 w-4" />
                      </button>
                      {place.phoneNumber && (
                        <button
                          type="button"
                          onClick={() => void placeCall(place.phoneNumber!)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-red/10 text-primary-red hover:bg-primary-red/20 cursor-pointer"
                          title={`Call ${place.phoneNumber}`}
                          aria-label={`Call ${place.name}`}
                        >
                          <PhoneCall className="h-4 w-4" />
                        </button>
                      )}
                      <a
                        href={buildDirectionsUrl(
                          place.latitude,
                          place.longitude,
                          currentLocation?.latitude,
                          currentLocation?.longitude,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-shakti-purple text-white hover:bg-shakti-purple/90"
                        title={t('location.directions')}
                        aria-label={`Directions to ${place.name}`}
                      >
                        <Navigation className="h-4 w-4" />
                      </a>
                    </div>
                  </div>
                );
              })}

              {nearbyPlaces.length > nearbyVisibleCount && (
                <button
                  type="button"
                  onClick={() => setNearbyVisibleCount((c) => c + 25)}
                  className="w-full rounded-2xl border border-shakti-purple/30 bg-white py-3 text-xs font-bold text-shakti-purple hover:bg-shakti-purple/5 dark:bg-charcoal cursor-pointer"
                >
                  Load More ({nearbyPlaces.length - nearbyVisibleCount} remaining)
                </button>
              )}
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
                {t('ui.locationTitle')}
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
              {t('ui.submitUnsafePin')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
