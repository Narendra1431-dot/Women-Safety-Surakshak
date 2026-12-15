import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import type { GpsStatus, HelpCategory, LocationData, LocationSource, NearbyPlace } from '@/types/location.types';
import { getDistanceKm } from '@/utils/location.utils';

const OVERPASS_ENDPOINTS = [
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
] as const;
const NEARBY_CLIENT_CACHE = new Map<
  string,
  { expiresAt: number; retrievedAt: number; source: string; places: NearbyPlace[] }
>();
const IN_FLIGHT_NEARBY_REQUESTS = new Map<string, Promise<NearbyPlace[]>>();
const PROVIDER_CIRCUITS = new Map<string, { failures: number; openUntil: number }>();
let lastNearbyHelpMeta: { cached: boolean; retrievedAt: number | null; source: string | null } = {
  cached: false,
  retrievedAt: null,
  source: null,
};
const NEARBY_SEARCH_RADIUS_METERS = 10000;
const NEARBY_TIMEOUT_MS = 25_000;
const NEARBY_FAST_PATH_TIMEOUT_MS = 4_000;
const NEARBY_LOCAL_CACHE_KEY = 'surakshak_nearby_cache_v1';
const NEARBY_PERSIST_TTL_MS = 15 * 60_000;

export function getLastNearbyHelpMeta(): {
  cached: boolean;
  retrievedAt: number | null;
  source: string | null;
} {
  return { ...lastNearbyHelpMeta };
}

function isCircuitOpen(endpoint: string): boolean {
  const entry = PROVIDER_CIRCUITS.get(endpoint);
  if (!entry) return false;
  if (Date.now() > entry.openUntil) {
    PROVIDER_CIRCUITS.delete(endpoint);
    return false;
  }
  return entry.failures >= 3;
}

function recordProviderSuccess(endpoint: string): void {
  PROVIDER_CIRCUITS.delete(endpoint);
}

function recordProviderFailure(endpoint: string): void {
  const prev = PROVIDER_CIRCUITS.get(endpoint) ?? { failures: 0, openUntil: 0 };
  const failures = prev.failures + 1;
  PROVIDER_CIRCUITS.set(endpoint, {
    failures,
    openUntil: failures >= 3 ? Date.now() + 60_000 : prev.openUntil,
  });
}

function storeNearbyCache(cacheKey: string, places: NearbyPlace[], source: string): void {
  const retrievedAt = Date.now();
  NEARBY_CLIENT_CACHE.set(cacheKey, {
    expiresAt: retrievedAt + 60_000,
    retrievedAt,
    source,
    places,
  });
  try {
    const raw = localStorage.getItem(NEARBY_LOCAL_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const keys = Object.keys(map);
    if (keys.length >= 4 && !map[cacheKey]) {
      delete map[keys[0]];
    }
    map[cacheKey] = {
      expiresAt: retrievedAt + NEARBY_PERSIST_TTL_MS,
      retrievedAt,
      source,
      places: places.slice(0, 120),
    };
    localStorage.setItem(NEARBY_LOCAL_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
  lastNearbyHelpMeta = { cached: false, retrievedAt, source };
}

export function getCachedNearbyHelpPlaces(
  latitude: number,
  longitude: number,
  radiusMeters = NEARBY_SEARCH_RADIUS_METERS,
): { places: NearbyPlace[]; retrievedAt: number; source: string } | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const safeRadius = Math.max(1000, Math.min(25000, Math.round(radiusMeters)));
  const cacheKey = `${latitude.toFixed(3)}:${longitude.toFixed(3)}:${safeRadius}`;
  const mem = NEARBY_CLIENT_CACHE.get(cacheKey);
  if (mem && mem.expiresAt > Date.now() && mem.places.length > 0) {
    return { places: mem.places, retrievedAt: mem.retrievedAt, source: mem.source };
  }
  try {
    const raw = localStorage.getItem(NEARBY_LOCAL_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<
      string,
      { expiresAt: number; retrievedAt: number; source: string; places: NearbyPlace[] }
    >;
    const entry = map[cacheKey];
    if (entry && entry.expiresAt > Date.now() && Array.isArray(entry.places) && entry.places.length > 0) {
      return { places: entry.places, retrievedAt: entry.retrievedAt, source: entry.source };
    }
  } catch {
    // ignore
  }
  return null;
}

interface OverpassElement {
  id: number;
  type: 'node' | 'way' | 'relation';
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
  error?: string;
}

function mapGeolocationError(err: GeolocationPositionError): { status: GpsStatus; message: string } {
  switch (err.code) {
    case 1:
      return { status: 'permission_denied', message: 'Location permission denied by browser or OS.' };
    case 2:
      return { status: 'disabled', message: 'Device location signal unavailable or disabled.' };
    case 3:
      return { status: 'unavailable', message: 'GPS fix timed out. Try again in an open area.' };
    default:
      return { status: 'unavailable', message: err.message || 'Location unavailable.' };
  }
}

function toLocationData(pos: GeolocationPosition): LocationData {
  return {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
    accuracy: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : undefined,
    timestamp: pos.timestamp || Date.now(),
  };
}

export async function probeLocationPermission(): Promise<PermissionState | 'unknown'> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const result = await navigator.permissions.query({ name: 'geolocation' });
    return result.state;
  } catch {
    return 'unknown';
  }
}

export async function requestFreshLocation(): Promise<{
  location: LocationData | null;
  source: LocationSource;
  status: GpsStatus;
  error: string | null;
}> {
  if (isAndroidNativeApp()) {
    try {
      const perm = await SurakshakNative.getPermissionStatus();
      if (!perm.fineLocation && !perm.coarseLocation) {
        const req = await SurakshakNative.requestLocationPermissions();
        if (!req.granted) {
          return {
            location: null,
            source: null,
            status: 'permission_denied',
            error: 'Location permission denied. Enable Precise or Approximate location in Android settings.',
          };
        }
      }
      if (perm.gpsEnabled === false && perm.networkLocationEnabled === false) {
        return {
          location: null,
          source: null,
          status: 'disabled',
          error: 'Device GPS/Location is turned off. Enable Location services.',
        };
      }
      const fix = await SurakshakNative.getCurrentLocation();
      const source: LocationSource = fix.source === 'last_known' ? 'last_known' : 'live_gps';
      const isStale = Date.now() - fix.timestamp > 120_000;
      return {
        location: {
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracy: fix.accuracy ?? undefined,
          timestamp: fix.timestamp,
        },
        source: isStale ? 'last_known' : source,
        status: isStale || source === 'last_known' ? 'last_known' : 'active',
        error: null,
      };
    } catch (err) {
      return {
        location: null,
        source: null,
        status: 'unavailable',
        error: err instanceof Error ? err.message : 'Unable to obtain native Android GPS fix.',
      };
    }
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({
      location: null,
      source: null,
      status: 'unavailable',
      error: 'Geolocation API is not supported in this browser.',
    });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          location: toLocationData(pos),
          source: 'live_gps',
          status: 'active',
          error: null,
        });
      },
      (err) => {
        const mapped = mapGeolocationError(err);
        if (err.code === 3) {
          // On timeout, attempt one cached/last-known fix up to 5 minutes old
          navigator.geolocation.getCurrentPosition(
            (cached) => {
              resolve({
                location: toLocationData(cached),
                source: 'last_known',
                status: 'last_known',
                error: null,
              });
            },
            () => {
              resolve({
                location: null,
                source: null,
                status: mapped.status,
                error: mapped.message,
              });
            },
            { enableHighAccuracy: false, timeout: 4000, maximumAge: 300_000 },
          );
          return;
        }

        resolve({
          location: null,
          source: null,
          status: mapped.status,
          error: mapped.message,
        });
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 5_000 },
    );
  });
}

export function watchLiveLocation(
  onUpdate: (location: LocationData, source: LocationSource) => void,
  onStatusError: (status: GpsStatus, message: string) => void,
): () => void {
  if (isAndroidNativeApp()) {
    let cancelled = false;
    let locHandle: { remove: () => Promise<void> } | null = null;
    let errHandle: { remove: () => Promise<void> } | null = null;

    void (async () => {
      try {
        locHandle = await SurakshakNative.addListener('onNativeLocation', (fix) => {
          if (cancelled) return;
          const isStale = Date.now() - fix.timestamp > 120_000;
          onUpdate(
            {
              latitude: fix.latitude,
              longitude: fix.longitude,
              accuracy: fix.accuracy ?? undefined,
              timestamp: fix.timestamp,
            },
            isStale ? 'last_known' : fix.source === 'last_known' ? 'last_known' : 'live_gps',
          );
        });
        errHandle = await SurakshakNative.addListener('onNativeLocationError', (err) => {
          if (cancelled) return;
          onStatusError(
            err.status === 'disabled' ? 'disabled' : 'unavailable',
            err.message || 'Location provider error.',
          );
        });
        await SurakshakNative.startLocationWatch();
      } catch (err) {
        if (!cancelled) {
          onStatusError(
            'permission_denied',
            err instanceof Error ? err.message : 'Unable to start Android location watch.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      void locHandle?.remove();
      void errHandle?.remove();
      void SurakshakNative.stopLocationWatch().catch(() => undefined);
    };
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    onStatusError('unavailable', 'Geolocation API is not supported in this browser.');
    return () => undefined;
  }

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      onUpdate(toLocationData(pos), 'live_gps');
    },
    (err) => {
      const mapped = mapGeolocationError(err);
      onStatusError(mapped.status, mapped.message);
    },
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 5_000 },
  );

  return () => {
    navigator.geolocation.clearWatch(watchId);
  };
}

function buildOverpassAddress(tags: Record<string, string> | undefined): string {
  if (!tags) return 'Nearby emergency facility';
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] ?? tags['addr:neighbourhood'],
    tags['addr:city'],
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return tags['addr:full'] || tags.operator || 'OpenStreetMap verified location';
}

function inferCategory(
  amenity: string | undefined,
  tags?: Record<string, string>,
): HelpCategory | null {
  const operatorType = (tags?.['operator:type'] ?? '').toLowerCase();
  const nameLower = (tags?.name ?? '').toLowerCase();
  switch (amenity) {
    case 'police':
      return 'police';
    case 'hospital':
      if (
        operatorType === 'government' ||
        operatorType === 'public' ||
        /govt|government|district|general hospital/i.test(nameLower)
      ) {
        return 'government_hospital';
      }
      if (
        operatorType === 'private' ||
        /private|apollo|fortis|max|care|yashoda|kims/i.test(nameLower)
      ) {
        return 'private_hospital';
      }
      return 'hospital';
    case 'clinic':
    case 'doctors':
      return 'clinic';
    case 'fire_station':
      return 'fire_station';
    case 'pharmacy':
      return /medical/i.test(nameLower) ? 'medical_shop' : 'pharmacy';
    case 'ambulance_station':
      return 'ambulance';
    case 'social_facility':
      return /women|sakhi|mahila/i.test(nameLower) ? 'women_help_centre' : 'emergency_support';
    case 'supermarket':
    case 'convenience':
    case 'grocery':
    case 'greengrocer':
    case 'dairy':
      return 'grocery';
    case 'bakery':
    case 'confectionery':
    case 'pastry':
      return 'bakery';
    case 'chemist':
      return 'medical_shop';
    case 'general':
    case 'department_store':
    case 'mall':
    case 'store':
      return 'shop';
    case 'restaurant':
    case 'cafe':
    case 'fast_food':
      return 'restaurant';
    case 'fuel':
    case 'gas_station':
      return 'petrol_station';
    case 'bus_station':
    case 'bus_stop':
    case 'platform':
    case 'taxi':
    case 'station':
    case 'subway_entrance':
    case 'transit_station':
      return 'public_transport';
    default:
      if (tags?.shop) {
        return 'shop';
      }
      return null;
  }
}

/**
 * Fetches real nearby Police Stations, Hospitals, Fire Stations, and Pharmacies
 * via the server-side `/api/nearby-help` Google Places proxy (using configured
 * GOOGLE_API_KEY & GOOGLE_CLOUD_PROJECT_NUMBER), falling back to OpenStreetMap
 * Overpass API when running without the backend proxy. Never fabricates POIs.
 */
export function clearNearbyHelpCache(): void {
  NEARBY_CLIENT_CACHE.clear();
  PROVIDER_CIRCUITS.clear();
  IN_FLIGHT_NEARBY_REQUESTS.clear();
  lastNearbyHelpMeta = { cached: false, retrievedAt: null, source: null };
}

export async function fetchRealNearbyHelpPlaces(
  latitude: number,
  longitude: number,
  externalSignal?: AbortSignal,
  radiusMeters = NEARBY_SEARCH_RADIUS_METERS,
  onPartialResults?: (places: NearbyPlace[], meta: { source: string; partial: boolean }) => void,
): Promise<NearbyPlace[]> {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error('Invalid GPS coordinates for nearby help.');
  }

  const safeRadius = Math.max(1000, Math.min(25000, Math.round(radiusMeters)));
  const isTestEnv = typeof process !== 'undefined' && Boolean(process.env?.VITEST);
  const cacheKey = `${latitude.toFixed(3)}:${longitude.toFixed(3)}:${safeRadius}`;
  const cached = !isTestEnv ? NEARBY_CLIENT_CACHE.get(cacheKey) : undefined;
  if (cached && cached.expiresAt > Date.now()) {
    lastNearbyHelpMeta = {
      cached: true,
      retrievedAt: cached.retrievedAt,
      source: cached.source,
    };
    return cached.places;
  }
  if (!isTestEnv && !externalSignal && IN_FLIGHT_NEARBY_REQUESTS.has(cacheKey)) {
    return IN_FLIGHT_NEARBY_REQUESTS.get(cacheKey)!;
  }

  const query = `[out:json][timeout:12];(node["amenity"~"^(police|hospital|clinic|doctors|fire_station|pharmacy|social_facility|fuel|bus_station|restaurant|cafe|fast_food)$"](around:${safeRadius},${latitude},${longitude});way["amenity"~"^(police|hospital|clinic|fire_station|pharmacy|social_facility|fuel|bus_station|restaurant)$"](around:${safeRadius},${latitude},${longitude});node["shop"~"^(supermarket|convenience|grocery|greengrocer|dairy|bakery|confectionery|pastry|chemist|department_store|mall|general)$"](around:${safeRadius},${latitude},${longitude});way["shop"~"^(supermarket|convenience|bakery|department_store|mall)$"](around:${safeRadius},${latitude},${longitude});node["highway"="bus_stop"](around:${safeRadius},${latitude},${longitude});node["public_transport"~"^(platform|station)$"](around:${safeRadius},${latitude},${longitude});node["railway"~"^(station|subway_entrance)$"](around:${safeRadius},${latitude},${longitude});node["emergency"="ambulance_station"](around:${safeRadius},${latitude},${longitude}););out center 300;`;
  const priorityQuery = `[out:json][timeout:4];(node["amenity"~"^(police|hospital|clinic|doctors|fire_station|pharmacy|social_facility)$"](around:${safeRadius},${latitude},${longitude});way["amenity"~"^(police|hospital|clinic|fire_station|pharmacy|social_facility)$"](around:${safeRadius},${latitude},${longitude});node["emergency"="ambulance_station"](around:${safeRadius},${latitude},${longitude}););out center 80;`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), NEARBY_TIMEOUT_MS);
  const onAbort = (): void => controller.abort();
  externalSignal?.addEventListener('abort', onAbort, { once: true });

  const parseOverpassElements = (elements: OverpassElement[]): NearbyPlace[] => {
    const seen = new Set<string>();
    const results: NearbyPlace[] = [];

    for (const el of elements) {
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      const rawType =
        el.tags?.amenity ??
        el.tags?.shop ??
        el.tags?.highway ??
        el.tags?.public_transport ??
        el.tags?.railway ??
        (el.tags?.emergency === 'ambulance_station' ? 'ambulance_station' : undefined);
      const category = inferCategory(rawType, el.tags);
      if (lat === undefined || lon === undefined || category === null) continue;

      const name = el.tags?.name?.trim() || `${category.replace('_', ' ')} facility`;
      const dedupeKey = `${category}:${name.toLowerCase()}:${lat.toFixed(4)}:${lon.toFixed(4)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const opening = el.tags?.opening_hours;
      results.push({
        id: `osm_${el.type}_${el.id}`,
        name,
        address: buildOverpassAddress(el.tags),
        latitude: lat,
        longitude: lon,
        isOpen: opening === '24/7' ? true : null,
        openingHoursText: opening,
        distanceKm: Number(getDistanceKm(latitude, longitude, lat, lon).toFixed(2)),
        phoneNumber: el.tags?.phone ?? el.tags?.['contact:phone'] ?? undefined,
        website: el.tags?.website ?? el.tags?.['contact:website'] ?? undefined,
        category,
        source: 'openstreetmap',
        attribution: '© OpenStreetMap contributors',
        retrievedAt: Date.now(),
      });
    }

    return results.sort((a, b) => a.distanceKm - b.distanceKm);
  };

  const runExecution = async (): Promise<NearbyPlace[]> => {
    // Fast-path emergency query runs CONCURRENTLY with the backend proxy
    // (previously it was awaited first, serializing the two slowest paths).
    // Whichever finishes first emits/renders; the other is not blocked.
    let priorityPlaces: NearbyPlace[] = [];
    let fastPathPromise: Promise<NearbyPlace[]> | null = null;
    if (!isTestEnv && onPartialResults) {
      const fastEndpoints = OVERPASS_ENDPOINTS.filter((e) => !isCircuitOpen(e)).slice(0, 2);
      if (fastEndpoints.length > 0) {
        const fastController = new AbortController();
        const fastTimer = setTimeout(() => fastController.abort(), NEARBY_FAST_PATH_TIMEOUT_MS);
        const onExternalAbortFast = (): void => fastController.abort();
        externalSignal?.addEventListener('abort', onExternalAbortFast, { once: true });
        fastPathPromise = (async (): Promise<NearbyPlace[]> => {
          try {
            const places = await Promise.any(
              fastEndpoints.map(async (ep) => {
                const res = await fetch(ep, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
                  body: `data=${encodeURIComponent(priorityQuery)}`,
                  signal: fastController.signal,
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = (await res.json()) as OverpassResponse;
                if (!Array.isArray(data.elements) || data.elements.length === 0) {
                  throw new Error('empty_fast_path');
                }
                const parsed = parseOverpassElements(data.elements);
                if (parsed.length === 0) throw new Error('empty_parsed');
                return parsed;
              }),
            );
            return places;
          } finally {
            clearTimeout(fastTimer);
            externalSignal?.removeEventListener('abort', onExternalAbortFast);
          }
        })();
        // Progressive rendering: emit partial emergency places as soon as the
        // fast-path lands, without waiting for the backend proxy.
        void fastPathPromise
          .then((places) => {
            if (places.length > 0) priorityPlaces = places;
            if (places.length > 0 && !controller.signal.aborted && !externalSignal?.aborted) {
              onPartialResults(places, { source: 'openstreetmap', partial: true });
            }
          })
          .catch(() => undefined);
      }
    }

    try {
      const apiBase =
        (typeof import.meta !== 'undefined' &&
          (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL?.replace(/\/$/, '')) ||
        '';
      // The backend proxy gets its OWN short timeout (6s) instead of sharing
      // the 25s overall budget: a hung proxy must not starve the direct
      // Overpass/Photon fallbacks that follow.
      const backendController = new AbortController();
      const backendTimer = setTimeout(() => backendController.abort(), 6000);
      const onExternalAbortBackend = (): void => backendController.abort();
      externalSignal?.addEventListener('abort', onExternalAbortBackend, { once: true });
      const apiResponse = await fetch(
        `${apiBase}/api/nearby-help?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}&radius=${encodeURIComponent(radiusMeters)}`,
        { signal: backendController.signal },
      ).finally(() => {
        clearTimeout(backendTimer);
        externalSignal?.removeEventListener('abort', onExternalAbortBackend);
      });
      const contentType = apiResponse.headers?.get('content-type') ?? '';
      const isJsonResponse = !contentType.includes('text/html');
      if (apiResponse.ok && isJsonResponse) {
        const apiPayload = (await apiResponse.json()) as {
          places?: NearbyPlace[];
          elements?: OverpassElement[];
        };
        if (Array.isArray(apiPayload.places)) {
          if (apiPayload.places.length > 0) {
            storeNearbyCache(cacheKey, apiPayload.places, 'backend_api');
          }
          return apiPayload.places;
        }
        if (Array.isArray(apiPayload.elements)) {
          const parsed = parseOverpassElements(apiPayload.elements);
          if (parsed.length > 0) {
            storeNearbyCache(cacheKey, parsed, 'openstreetmap');
          }
          return parsed;
        }
      } else if (
        apiResponse.status !== 404 &&
        apiResponse.status !== 429 &&
        apiResponse.status !== 502 &&
        apiResponse.status !== 503 &&
        isJsonResponse
      ) {
        throw new Error(`Nearby help request failed with HTTP ${apiResponse.status}`);
      }
      // On 404, 429, 502, 503, or HTML-200 from backend proxy, use native Android HTTP client (real User-Agent, no CORS)
      if (isAndroidNativeApp()) {
        try {
          const nativeRes = await SurakshakNative.fetchNearbyPlacesNative({
            latitude,
            longitude,
            radiusMeters,
          });
          if (nativeRes.rawJson) {
            const parsedJson = JSON.parse(nativeRes.rawJson) as OverpassResponse;
            const parsedPlaces = parseOverpassElements(parsedJson.elements ?? []);
            if (parsedPlaces.length > 0) {
              storeNearbyCache(cacheKey, parsedPlaces, 'openstreetmap');
              return parsedPlaces;
            }
          }
          if (Array.isArray(nativeRes.places) && nativeRes.places.length > 0) {
            const mapped: NearbyPlace[] = nativeRes.places
              .map((p) => ({
                id: p.id,
                name: p.name,
                address: p.address,
                latitude: p.latitude,
                longitude: p.longitude,
                isOpen: null,
                distanceKm: Number(getDistanceKm(latitude, longitude, p.latitude, p.longitude).toFixed(2)),
                category: p.category as HelpCategory,
                source: 'openstreetmap' as const,
                attribution: '© OpenStreetMap contributors',
              }))
              .sort((a, b) => a.distanceKm - b.distanceKm);
            storeNearbyCache(cacheKey, mapped, 'openstreetmap');
            return mapped;
          }
          if (nativeRes.lastHttpStatus && nativeRes.lastHttpStatus !== 200) {
            throw new Error(`Nearby help request failed with HTTP ${nativeRes.lastHttpStatus}`);
          }
        } catch (nativeErr) {
          if (nativeErr instanceof Error && nativeErr.message.startsWith('Nearby help request failed')) {
            throw nativeErr;
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Nearby help request failed')) {
        throw err;
      }
      // Backend proxy not mounted or returned 502 -> query Overpass directly
    }

    // Backend proxy yielded nothing usable: prefer the concurrent fast-path
    // emergency results before slower full-catalog fallbacks.
    if (fastPathPromise) {
      try {
        const fastPlaces = await fastPathPromise;
        if (fastPlaces.length > 0) {
          storeNearbyCache(cacheKey, fastPlaces, 'openstreetmap');
          return fastPlaces;
        }
      } catch {
        // Fast-path failed too; continue to full-catalog providers.
      }
    }

    let lastHttpStatus: number | null = null;
    // Query all non-open Overpass endpoints IN PARALLEL (bounded by the
    // endpoint count, 4) instead of serially: one slow endpoint no longer
    // delays the others. First non-empty result wins; others are aborted.
    const overpassController = new AbortController();
    const overpassTimer = setTimeout(() => overpassController.abort(), 10_000);
    const onExternalAbortOverpass = (): void => overpassController.abort();
    externalSignal?.addEventListener('abort', onExternalAbortOverpass, { once: true });
    try {
      const liveEndpoints = OVERPASS_ENDPOINTS.filter((e) => isTestEnv || !isCircuitOpen(e));
      const queryOverpassEndpoint = async (endpoint: string): Promise<NearbyPlace[]> => {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: `data=${encodeURIComponent(query)}`,
          signal: overpassController.signal,
        });
        if (!response.ok) {
          lastHttpStatus = response.status;
          recordProviderFailure(endpoint);
          throw new Error(`HTTP ${response.status}`);
        }
        const ct = response.headers?.get('content-type') ?? '';
        if (ct.includes('text/html') || ct.includes('xml')) {
          recordProviderFailure(endpoint);
          throw new Error('non_json_response');
        }
        const payload = (await response.json()) as OverpassResponse;
        if (payload.error || !Array.isArray(payload.elements)) {
          recordProviderFailure(endpoint);
          throw new Error('invalid_overpass_payload');
        }
        recordProviderSuccess(endpoint);
        const overpassResults = parseOverpassElements(payload.elements);
        if (overpassResults.length === 0) throw new Error('empty_overpass_results');
        return overpassResults;
      };

      let winner: NearbyPlace[] | null = null;
      if (isTestEnv) {
        for (const endpoint of liveEndpoints) {
          try {
            winner = await queryOverpassEndpoint(endpoint);
            break;
          } catch {
            // try next endpoint sequentially in test env
          }
        }
      } else if (liveEndpoints.length > 0) {
        winner = await Promise.any(liveEndpoints.map((ep) => queryOverpassEndpoint(ep))).catch(
          () => null,
        );
      }
      if (controller.signal.aborted || externalSignal?.aborted) {
        throw new Error('aborted');
      }
      if (winner && winner.length > 0) {
        const retrievedAt = Date.now();
        NEARBY_CLIENT_CACHE.set(cacheKey, {
          expiresAt: retrievedAt + 60_000,
          retrievedAt,
          source: 'openstreetmap',
          places: winner,
        });
        lastNearbyHelpMeta = { cached: false, retrievedAt, source: 'openstreetmap' };
        return winner;
      }
    } catch (err) {
      if (controller.signal.aborted || externalSignal?.aborted) throw err;
      // fall through to Photon/Nominatim fallbacks
    } finally {
      clearTimeout(overpassTimer);
      overpassController.abort();
      externalSignal?.removeEventListener('abort', onExternalAbortOverpass);
    }

    // Parallel Photon OSM fallback (browser-friendly CORS & fast parallel queries, never blocking on sequential Nominatim loops)
    const photonSeen = new Set<string>();
    const photonResults: NearbyPlace[] = [];
    const photonCategories: Array<{ q: string; cat: HelpCategory }> = [
      { q: 'hospital', cat: 'hospital' },
      { q: 'police', cat: 'police' },
      { q: 'pharmacy', cat: 'pharmacy' },
      { q: 'supermarket', cat: 'grocery' },
      { q: 'restaurant', cat: 'restaurant' },
    ];
    await Promise.allSettled(
      photonCategories.map(async (item) => {
        try {
          const pUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(item.q)}&lat=${latitude}&lon=${longitude}&limit=5`;
          const pRes = await fetch(pUrl, { signal: controller.signal });
          if (!pRes?.ok) return;
          const pJson = (await pRes.json()) as {
            features?: Array<{
              geometry?: { coordinates?: [number, number] };
              properties?: { osm_id?: number; name?: string; street?: string; district?: string; city?: string };
            }>;
          };
          for (const f of pJson.features ?? []) {
            const coords = f.geometry?.coordinates;
            if (!coords || coords.length < 2) continue;
            const lon = Number(coords[0]);
            const lat = Number(coords[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const name = f.properties?.name?.trim() || item.q;
            const dedupeKey = `${item.cat}:${name.toLowerCase()}:${lat.toFixed(4)}:${lon.toFixed(4)}`;
            if (photonSeen.has(dedupeKey)) continue;
            photonSeen.add(dedupeKey);
            const addr = [f.properties?.street, f.properties?.district, f.properties?.city].filter(Boolean).join(', ') || 'OpenStreetMap area';
            photonResults.push({
              id: `photon_${item.cat}_${f.properties?.osm_id ?? Math.random()}`,
              name,
              address: addr,
              latitude: lat,
              longitude: lon,
              isOpen: null,
              distanceKm: Number(getDistanceKm(latitude, longitude, lat, lon).toFixed(2)),
              category: item.cat,
              source: 'openstreetmap',
            });
          }
        } catch {
          // ignore individual Photon failure
        }
      }),
    );
    if (photonResults.length > 0) {
      const sorted = photonResults.sort((a, b) => a.distanceKm - b.distanceKm);
      storeNearbyCache(cacheKey, sorted, 'openstreetmap');
      return sorted;
    }

    // Bounded parallel Nominatim fallback when Overpass and Photon return 0 POIs
    const delta = Math.max(0.045, Math.min(0.12, radiusMeters / 111000));
    const viewbox = `${longitude - delta},${latitude + delta},${longitude + delta},${latitude - delta}`;
    const nomCategories: Array<{ q: string; cat: HelpCategory }> = [
      { q: 'police', cat: 'police' },
      { q: 'hospital', cat: 'hospital' },
      { q: 'clinic', cat: 'clinic' },
      { q: 'pharmacy', cat: 'pharmacy' },
      { q: 'grocery', cat: 'grocery' },
      { q: 'bakery', cat: 'bakery' },
      { q: 'restaurant', cat: 'restaurant' },
    ];
    const nomSeen = new Set<string>();
    const nomResults: NearbyPlace[] = [];
    await Promise.allSettled(
      nomCategories.map(async (item) => {
        try {
          const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&bounded=1&viewbox=${encodeURIComponent(viewbox)}&q=${encodeURIComponent(item.q)}`;
          const res = await fetch(url, { signal: controller.signal });
          if (!res?.ok) return;
          const rows = (await res.json()) as Array<{
            place_id?: number;
            display_name?: string;
            lat?: string;
            lon?: string;
          }>;
          for (const r of rows) {
            const lat = Number(r.lat);
            const lon = Number(r.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const parts = (r.display_name ?? '').split(',');
            const name = parts[0]?.trim() || item.q;
            const dedupeKey = `${item.cat}:${name.toLowerCase()}:${lat.toFixed(4)}:${lon.toFixed(4)}`;
            if (nomSeen.has(dedupeKey)) continue;
            nomSeen.add(dedupeKey);
            nomResults.push({
              id: `nom_${item.cat}_${r.place_id ?? Math.random()}`,
              name,
              address: parts.slice(1, 4).join(', ').trim() || 'Nearby area',
              latitude: lat,
              longitude: lon,
              isOpen: null,
              distanceKm: Number(getDistanceKm(latitude, longitude, lat, lon).toFixed(2)),
              category: item.cat,
              source: 'openstreetmap',
            });
          }
        } catch {
          // ignore individual Nominatim failure
        }
      }),
    );
    if (nomResults.length > 0) {
      const sorted = nomResults.sort((a, b) => a.distanceKm - b.distanceKm);
      storeNearbyCache(cacheKey, sorted, 'nominatim');
      return sorted;
    }

    if (priorityPlaces.length > 0) {
      storeNearbyCache(cacheKey, priorityPlaces, 'openstreetmap');
      return priorityPlaces;
    }

    if (lastHttpStatus !== null) {
      throw new Error(`Nearby help request failed with HTTP ${lastHttpStatus}`);
    }
    return [];
  };

  try {
    const promise = runExecution();
    if (!isTestEnv && !externalSignal) {
      IN_FLIGHT_NEARBY_REQUESTS.set(cacheKey, promise);
    }
    return await promise;
  } finally {
    IN_FLIGHT_NEARBY_REQUESTS.delete(cacheKey);
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

export function buildDirectionsUrl(
  latitude: number,
  longitude: number,
  originLatitude?: number | null,
  originLongitude?: number | null,
): string {
  const originParam =
    originLatitude !== undefined &&
    originLatitude !== null &&
    originLongitude !== undefined &&
    originLongitude !== null &&
    Number.isFinite(originLatitude) &&
    Number.isFinite(originLongitude)
      ? `&origin=${originLatitude},${originLongitude}`
      : '';
  return `https://www.google.com/maps/dir/?api=1${originParam}&destination=${latitude},${longitude}`;
}

export interface DestinationSearchResult {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export async function searchDestinations(
  query: string,
  nearLat?: number,
  nearLng?: number,
): Promise<DestinationSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];
  const viewboxParam =
    nearLat !== undefined && nearLng !== undefined
      ? `&viewbox=${nearLng - 0.5},${nearLat + 0.5},${nearLng + 0.5},${nearLat - 0.5}`
      : '';
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(trimmed)}&limit=5${viewboxParam}`;
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'SurakshakWomenSafety/1.0' },
  });
  if (!resp.ok) {
    throw new Error(`Destination search failed (HTTP ${resp.status})`);
  }
  const items = (await resp.json()) as Array<{
    place_id?: number;
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;
  if (!Array.isArray(items)) return [];
  return items
    .map((it) => {
      const lat = Number(it.lat);
      const lon = Number(it.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      return {
        id: String(it.place_id ?? `${lat}_${lon}`),
        name: it.display_name ?? `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
        latitude: lat,
        longitude: lon,
      };
    })
    .filter((x): x is DestinationSearchResult => x !== null);
}

export interface RouteSummary {
  distanceKm: number;
  etaMinutes: number;
  points: Array<{ latitude: number; longitude: number }>;
  source: 'osrm' | 'direct_fallback';
}

export async function fetchRouteSummary(
  origin: { latitude: number; longitude: number },
  dest: { latitude: number; longitude: number },
): Promise<RouteSummary> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${dest.longitude},${dest.latitude}?overview=simplified&geometries=geojson`;
    const resp = await fetch(url);
    if (resp.ok) {
      const data = (await resp.json()) as {
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const first = data.routes?.[0];
      if (first && typeof first.distance === 'number' && typeof first.duration === 'number') {
        const coords = (first.geometry?.coordinates ?? []).map(([lng, lat]) => ({
          latitude: lat,
          longitude: lng,
        }));
        return {
          distanceKm: Number((first.distance / 1000).toFixed(2)),
          etaMinutes: Math.max(1, Math.round(first.duration / 60)),
          points: coords.length >= 2 ? coords : [origin, dest],
          source: 'osrm',
        };
      }
    }
  } catch {
    // Fall back to straight-line distance & conservative urban speed
  }
  const distKm = Number(
    getDistanceKm(origin.latitude, origin.longitude, dest.latitude, dest.longitude).toFixed(2),
  );
  return {
    distanceKm: distKm,
    etaMinutes: Math.max(1, Math.round((distKm / 25) * 60)),
    points: [origin, dest],
    source: 'direct_fallback',
  };
}

export async function shareLocationText(title: string, text: string): Promise<boolean> {
  if (isAndroidNativeApp()) {
    try {
      const res = await SurakshakNative.shareText({ title, text });
      return res.shared;
    } catch {
      return false;
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return true;
    } catch {
      return false;
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
