import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import type { GpsStatus, HelpCategory, LocationData, LocationSource, NearbyPlace } from '@/types/location.types';
import { getDistanceKm } from '@/utils/location.utils';

const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';
const NEARBY_SEARCH_RADIUS_METERS = 5000;
const NEARBY_TIMEOUT_MS = 12_000;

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

function inferCategory(amenity: string | undefined): HelpCategory | null {
  switch (amenity) {
    case 'police':
      return 'police';
    case 'hospital':
    case 'clinic':
      return 'hospital';
    case 'fire_station':
      return 'fire_station';
    case 'pharmacy':
      return 'pharmacy';
    default:
      return null;
  }
}

function defaultHelplineForCategory(category: HelpCategory): string {
  switch (category) {
    case 'police':
      return '112';
    case 'hospital':
      return '108';
    case 'fire_station':
      return '101';
    case 'pharmacy':
      return '104';
  }
}

/**
 * Fetches real nearby Police Stations, Hospitals, Fire Stations, and Pharmacies
 * via the server-side `/api/nearby-help` Google Places proxy (using configured
 * GOOGLE_API_KEY & GOOGLE_CLOUD_PROJECT_NUMBER), falling back to OpenStreetMap
 * Overpass API when running without the backend proxy. Never fabricates POIs.
 */
export async function fetchRealNearbyHelpPlaces(
  latitude: number,
  longitude: number,
  externalSignal?: AbortSignal,
): Promise<NearbyPlace[]> {
  const query = `[out:json][timeout:10];(node["amenity"~"^(police|hospital|fire_station|pharmacy)$"](around:${NEARBY_SEARCH_RADIUS_METERS},${latitude},${longitude});way["amenity"~"^(police|hospital|fire_station|pharmacy)$"](around:${NEARBY_SEARCH_RADIUS_METERS},${latitude},${longitude}););out center 40;`;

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
      const category = inferCategory(el.tags?.amenity);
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
        distanceKm: Number(getDistanceKm(latitude, longitude, lat, lon).toFixed(2)),
        phoneNumber:
          el.tags?.phone ?? el.tags?.['contact:phone'] ?? defaultHelplineForCategory(category),
        category,
      });
    }

    return results.sort((a, b) => a.distanceKm - b.distanceKm);
  };

  try {
    try {
      const apiResponse = await fetch(
        `/api/nearby-help?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`,
        { signal: controller.signal },
      );
      if (apiResponse.ok) {
        const apiPayload = (await apiResponse.json()) as {
          places?: NearbyPlace[];
          elements?: OverpassElement[];
        };
        if (Array.isArray(apiPayload.places)) {
          return apiPayload.places;
        }
        if (Array.isArray(apiPayload.elements)) {
          return parseOverpassElements(apiPayload.elements);
        }
      } else if (apiResponse.status !== 404) {
        throw new Error(`Nearby help request failed with HTTP ${apiResponse.status}`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Nearby help request failed')) {
        throw err;
      }
      // Backend proxy not mounted (e.g., static build) -> query Overpass directly
    }

    const response = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Nearby help request failed with HTTP ${response.status}`);
    }
    const payload = (await response.json()) as OverpassResponse;
    return parseOverpassElements(payload.elements ?? []);
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

export function buildDirectionsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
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
