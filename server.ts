import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

interface NearbyPlaceDto {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  isOpen: boolean | null;
  distanceKm: number;
  phoneNumber?: string;
  category: 'police' | 'hospital' | 'fire_station' | 'pharmacy';
  googleMapsUri?: string;
}

interface GooglePlaceItem {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  primaryType?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  currentOpeningHours?: { openNow?: boolean };
  googleMapsUri?: string;
}

interface OverpassElement {
  id: number;
  type: 'node' | 'way' | 'relation';
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const PORT = 3000;
const PLACES_ENDPOINT = 'https://places.googleapis.com/v1/places:searchNearby';
const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';
const SEARCH_RADIUS_METERS = 5000.0;

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function mapCategory(rawType: string | undefined): NearbyPlaceDto['category'] | null {
  switch (rawType) {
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

function defaultHelpline(category: NearbyPlaceDto['category']): string {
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

async function fetchFromGooglePlaces(
  lat: number,
  lng: number,
  apiKey: string,
  projectNumber: string | undefined,
): Promise<NearbyPlaceDto[] | null> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': apiKey,
    'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
    'X-Goog-FieldMask':
      'places.id,places.displayName,places.formattedAddress,places.location,places.primaryType,places.nationalPhoneNumber,places.internationalPhoneNumber,places.currentOpeningHours,places.googleMapsUri',
  };
  if (projectNumber) {
    headers['X-Goog-User-Project'] = projectNumber;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(PLACES_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        includedTypes: ['police', 'hospital', 'fire_station', 'pharmacy'],
        maxResultCount: 20,
        rankPreference: 'DISTANCE',
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: SEARCH_RADIUS_METERS,
          },
        },
      }),
      signal: controller.signal,
    });

    // Do not auto-retry 400, 403, or 429 from Places API (New)
    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as { places?: GooglePlaceItem[] };
    const items = payload.places ?? [];
    const results: NearbyPlaceDto[] = [];

    for (const p of items) {
      const pLat = p.location?.latitude;
      const pLng = p.location?.longitude;
      const category = mapCategory(p.primaryType);
      if (pLat === undefined || pLng === undefined || category === null) continue;
      results.push({
        id: p.id ? `gplaces_${p.id}` : `gplaces_${pLat}_${pLng}`,
        name: p.displayName?.text?.trim() || `${category.replace('_', ' ')} facility`,
        address: p.formattedAddress || 'Google Places verified location',
        latitude: pLat,
        longitude: pLng,
        isOpen: p.currentOpeningHours?.openNow ?? null,
        distanceKm: Number(haversineKm(lat, lng, pLat, pLng).toFixed(2)),
        phoneNumber: p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? defaultHelpline(category),
        category,
        googleMapsUri: p.googleMapsUri,
      });
    }

    return results.sort((a, b) => a.distanceKm - b.distanceKm);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchFromOverpass(lat: number, lng: number): Promise<NearbyPlaceDto[]> {
  const query = `[out:json][timeout:10];(node["amenity"~"^(police|hospital|fire_station|pharmacy)$"](around:${SEARCH_RADIUS_METERS},${lat},${lng});way["amenity"~"^(police|hospital|fire_station|pharmacy)$"](around:${SEARCH_RADIUS_METERS},${lat},${lng}););out center 40;`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Overpass upstream returned HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { elements?: OverpassElement[]; error?: string };
    if (payload.error || !Array.isArray(payload.elements)) {
      throw new Error(payload.error || 'Overpass returned an invalid response');
    }
    const results: NearbyPlaceDto[] = [];
    const seen = new Set<string>();

    for (const el of payload.elements) {
      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      const category = mapCategory(el.tags?.amenity);
      if (pLat === undefined || pLng === undefined || category === null) continue;

      const name = el.tags?.name?.trim() || `${category.replace('_', ' ')} facility`;
      const dedupeKey = `${category}:${name.toLowerCase()}:${pLat.toFixed(4)}:${pLng.toFixed(4)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const addressParts = [
        el.tags?.['addr:housenumber'],
        el.tags?.['addr:street'],
        el.tags?.['addr:suburb'] ?? el.tags?.['addr:neighbourhood'],
        el.tags?.['addr:city'],
      ].filter(Boolean);

      results.push({
        id: `osm_${el.type}_${el.id}`,
        name,
        address:
          addressParts.length > 0
            ? addressParts.join(', ')
            : el.tags?.['addr:full'] || el.tags?.operator || 'OpenStreetMap verified location',
        latitude: pLat,
        longitude: pLng,
        isOpen: el.tags?.opening_hours === '24/7' ? true : null,
        distanceKm: Number(haversineKm(lat, lng, pLat, pLng).toFixed(2)),
        phoneNumber:
          el.tags?.phone ?? el.tags?.['contact:phone'] ?? defaultHelpline(category),
        category,
      });
    }

    return results.sort((a, b) => a.distanceKm - b.distanceKm);
  } finally {
    clearTimeout(timeoutId);
  }
}

interface NominatimItem {
  place_id?: number;
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  extratags?: Record<string, string>;
}

async function fetchFromNominatim(lat: number, lng: number): Promise<NearbyPlaceDto[]> {
  const delta = 0.06;
  const viewbox = `${lng - delta},${lat + delta},${lng + delta},${lat - delta}`;
  const categories: NearbyPlaceDto['category'][] = ['police', 'hospital', 'fire_station', 'pharmacy'];
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12_000);

  try {
    const batches = await Promise.all(
      categories.map(async (cat) => {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&amenity=${cat}&viewbox=${encodeURIComponent(viewbox)}&bounded=1&addressdetails=1&extratags=1&limit=6`;
        const resp = await fetch(url, {
          headers: { 'User-Agent': 'WomenSafetyApp/1.0 (emergency-nearby-help)' },
          signal: controller.signal,
        });
        if (!resp.ok) return [] as NearbyPlaceDto[];
        const items = (await resp.json()) as NominatimItem[];
        if (!Array.isArray(items)) return [] as NearbyPlaceDto[];

        return items
          .map((item): NearbyPlaceDto | null => {
            const pLat = Number(item.lat);
            const pLng = Number(item.lon);
            if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) return null;
            const rawAddress = item.display_name ?? '';
            const shortAddress = rawAddress.split(',').slice(1, 4).join(',').trim() || rawAddress;
            return {
              id: `nom_${item.osm_type ?? 'n'}_${item.osm_id ?? item.place_id ?? `${pLat}_${pLng}`}`,
              name: item.name?.trim() || `${cat.replace('_', ' ')} facility`,
              address: shortAddress || 'OpenStreetMap verified location',
              latitude: pLat,
              longitude: pLng,
              isOpen: item.extratags?.opening_hours === '24/7' ? true : null,
              distanceKm: Number(haversineKm(lat, lng, pLat, pLng).toFixed(2)),
              phoneNumber:
                item.extratags?.phone ?? item.extratags?.['contact:phone'] ?? defaultHelpline(cat),
              category: cat,
            };
          })
          .filter((x): x is NearbyPlaceDto => x !== null);
      }),
    );

    const seen = new Set<string>();
    const combined: NearbyPlaceDto[] = [];
    for (const item of batches.flat()) {
      const key = `${item.category}:${item.name.toLowerCase()}:${item.latitude.toFixed(4)}:${item.longitude.toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
    }
    return combined.sort((a, b) => a.distanceKm - b.distanceKm);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      projectNumber: process.env.GOOGLE_CLOUD_PROJECT_NUMBER ?? null,
      googleApiConfigured: Boolean(process.env.GOOGLE_API_KEY),
    });
  });

  app.get('/api/nearby-help', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const apiKey = process.env.GOOGLE_API_KEY?.trim();
    const projectNumber = process.env.GOOGLE_CLOUD_PROJECT_NUMBER?.trim();

    if (apiKey) {
      const gPlaces = await fetchFromGooglePlaces(lat, lng, apiKey, projectNumber);
      if (gPlaces !== null && gPlaces.length > 0) {
        res.json({ source: 'google_places', projectNumber: projectNumber ?? null, places: gPlaces });
        return;
      }
    }

    try {
      const osmPlaces = await fetchFromOverpass(lat, lng);
      if (osmPlaces.length > 0) {
        res.json({ source: 'openstreetmap', projectNumber: projectNumber ?? null, places: osmPlaces });
        return;
      }
    } catch {
      // Fall through to Nominatim OSM bounded search
    }

    try {
      const nomPlaces = await fetchFromNominatim(lat, lng);
      res.json({ source: 'nominatim', projectNumber: projectNumber ?? null, places: nomPlaces });
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Could not fetch nearby emergency services.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Women Safety server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
