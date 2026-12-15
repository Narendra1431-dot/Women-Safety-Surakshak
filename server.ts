import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApps as getAdminApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { createCommunityRouter } from './src/services/community/community-backend';
import { createIncidentCommRouter } from './src/services/incident/incident-backend';
import { createRadarRouter } from './src/services/radar/radar-backend';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { PRIVACY_HTML, TERMS_HTML } from './src/server/legal-pages';

interface NearbyPlaceDto {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  isOpen: boolean | null;
  openingHoursText?: string;
  distanceKm: number;
  phoneNumber?: string;
  category:
    | 'police'
    | 'hospital'
    | 'clinic'
    | 'government_hospital'
    | 'private_hospital'
    | 'fire_station'
    | 'pharmacy'
    | 'medical_shop'
    | 'ambulance'
    | 'women_help_centre'
    | 'emergency_support'
    | 'grocery'
    | 'shop'
    | 'bakery'
    | 'restaurant'
    | 'petrol_station'
    | 'public_transport';
  source: 'google_places' | 'openstreetmap' | 'nominatim';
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
const OVERPASS_ENDPOINTS = [
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
] as const;
const DEFAULT_SEARCH_RADIUS_METERS = 10000.0;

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

function mapCategory(
  rawType: string | undefined,
  tags?: Record<string, string>,
): NearbyPlaceDto['category'] | null {
  const operatorType = (tags?.['operator:type'] ?? '').toLowerCase();
  const nameLower = (tags?.name ?? '').toLowerCase();
  switch (rawType) {
    case 'police':
      return 'police';
    case 'hospital':
      if (operatorType === 'government' || operatorType === 'public' || /govt|government|district|general hospital/i.test(nameLower)) {
        return 'government_hospital';
      }
      if (operatorType === 'private' || /private|apollo|fortis|max|care|yashoda|kims/i.test(nameLower)) {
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
    case 'grocery_store':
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
    case 'shopping_mall':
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

async function fetchFromGooglePlaces(
  lat: number,
  lng: number,
  radiusMeters: number,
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
        includedTypes: ['police', 'hospital', 'fire_station', 'pharmacy', 'supermarket', 'grocery_store', 'bakery', 'restaurant', 'store', 'gas_station', 'bus_station'],
        maxResultCount: 20,
        rankPreference: 'DISTANCE',
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: radiusMeters,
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
        phoneNumber: p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? undefined,
        category,
        source: 'google_places',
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

async function fetchFromOverpass(
  lat: number,
  lng: number,
  radiusMeters = DEFAULT_SEARCH_RADIUS_METERS,
): Promise<NearbyPlaceDto[]> {
  const query = `[out:json][timeout:20];(node["amenity"~"^(police|hospital|clinic|doctors|fire_station|pharmacy|social_facility|fuel|bus_station|restaurant|cafe|fast_food)$"](around:${radiusMeters},${lat},${lng});way["amenity"~"^(police|hospital|clinic|fire_station|pharmacy|social_facility|fuel|bus_station|restaurant)$"](around:${radiusMeters},${lat},${lng});node["shop"~"^(supermarket|convenience|grocery|greengrocer|dairy|bakery|confectionery|pastry|chemist|department_store|mall|general)$"](around:${radiusMeters},${lat},${lng});way["shop"~"^(supermarket|convenience|bakery|department_store|mall)$"](around:${radiusMeters},${lat},${lng});node["highway"="bus_stop"](around:${radiusMeters},${lat},${lng});node["public_transport"~"^(platform|station)$"](around:${radiusMeters},${lat},${lng});node["railway"~"^(station|subway_entrance)$"](around:${radiusMeters},${lat},${lng});node["emergency"="ambulance_station"](around:${radiusMeters},${lat},${lng}););out center 300;`;

  let lastError: Error | null = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35_000);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!response.ok) {
        lastError = new Error(`Overpass upstream returned HTTP ${response.status}`);
        continue;
      }
      const payload = (await response.json()) as { elements?: OverpassElement[]; error?: string };
      if (payload.error || !Array.isArray(payload.elements)) {
        lastError = new Error(payload.error || 'Overpass returned an invalid response');
        continue;
      }
      const results: NearbyPlaceDto[] = [];
      const seen = new Set<string>();

      for (const el of payload.elements) {
        const pLat = el.lat ?? el.center?.lat;
        const pLng = el.lon ?? el.center?.lon;
        const rawType =
          el.tags?.amenity ??
          el.tags?.shop ??
          el.tags?.highway ??
          el.tags?.public_transport ??
          el.tags?.railway ??
          (el.tags?.emergency === 'ambulance_station' ? 'ambulance_station' : undefined);
        const category = mapCategory(rawType, el.tags);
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
          openingHoursText: el.tags?.opening_hours,
          distanceKm: Number(haversineKm(lat, lng, pLat, pLng).toFixed(2)),
          phoneNumber: el.tags?.phone ?? el.tags?.['contact:phone'] ?? undefined,
          category,
          source: 'openstreetmap',
        });
      }

      return results.sort((a, b) => a.distanceKm - b.distanceKm);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Overpass request failed');
    } finally {
      clearTimeout(timeoutId);
    }
  }
  throw lastError ?? new Error('Overpass providers unavailable');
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

async function fetchFromNominatim(
  lat: number,
  lng: number,
  radiusMeters = DEFAULT_SEARCH_RADIUS_METERS,
): Promise<NearbyPlaceDto[]> {
  const delta = Math.max(0.05, Math.min(0.15, radiusMeters / 111000));
  const viewbox = `${lng - delta},${lat + delta},${lng + delta},${lat - delta}`;
  const categories: NearbyPlaceDto['category'][] = ['police', 'hospital', 'clinic', 'pharmacy', 'grocery', 'shop', 'bakery', 'restaurant', 'fire_station'];
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12_000);

  try {
    const batches: NearbyPlaceDto[][] = [];
    for (const cat of categories) {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&amenity=${cat}&viewbox=${encodeURIComponent(viewbox)}&bounded=1&addressdetails=1&extratags=1&limit=6`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'SurakshakWomenSafety/1.0 (emergency-nearby-help)' },
        signal: controller.signal,
      });
      if (!resp.ok) continue;
      const items = (await resp.json()) as NominatimItem[];
      if (!Array.isArray(items)) continue;
      batches.push(
        items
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
              openingHoursText: item.extratags?.opening_hours,
              distanceKm: Number(haversineKm(lat, lng, pLat, pLng).toFixed(2)),
              phoneNumber:
                item.extratags?.phone ?? item.extratags?.['contact:phone'] ?? undefined,
              category: cat,
              source: 'nominatim',
            };
          })
          .filter((x): x is NearbyPlaceDto => x !== null),
      );
    }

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

const sosEventSchema = z.object({
  id: z.string().min(1).max(100),
  timestamp: z.number().finite(),
  triggerMethod: z.enum(['button', 'shake', 'volume', 'suspicious_follow', 'long_press']),
  status: z.enum(['triggered', 'cancelled', 'dispatched', 'failed']),
  locationUrl: z.string().max(500),
  gpsStatus: z.string().max(64),
  primaryContactPhone: z.string().max(32).optional(),
  recipientCount: z.number().int().min(0).max(50),
  smsStatus: z.enum([
    'draft_requested',
    'handoff_opened',
    'queued',
    'provider_accepted',
    'sent',
    'delivered',
    'failed',
    'unknown',
  ]),
});

const incidentPhotoSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  sizeBytes: z.number().int().min(1).max(3 * 1024 * 1024),
  mimeType: z.string().regex(/^image\/(jpeg|png|webp|gif)$/i),
  dataUrl: z.string().max(4 * 1024 * 1024),
});

const incidentCreateSchema = z.object({
  id: z.string().min(1).max(100),
  incidentCode: z.string().min(1).max(64).optional(),
  reportedBy: z.string().min(1).max(100),
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(1000),
  category: z.enum(['poorly_lit', 'isolated', 'harassment_reported', 'other']),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  accuracy: z.number().min(0).max(100000).nullable().optional(),
  locationLabel: z.string().max(200),
  isAnonymous: z.boolean(),
  incidentAt: z.number().finite().optional(),
  createdAt: z.number().finite(),
  photos: z.array(incidentPhotoSchema).max(5).optional(),
});

const incidentPatchSchema = z.object({
  title: z.string().trim().min(3).max(100).optional(),
  description: z.string().trim().min(10).max(1000).optional(),
  category: z.enum(['poorly_lit', 'isolated', 'harassment_reported', 'other']).optional(),
  isAnonymous: z.boolean().optional(),
  incidentAt: z.number().finite().optional(),
});

interface StoredIncident extends z.infer<typeof incidentCreateSchema> {
  status: 'synced' | 'under_review' | 'acknowledged' | 'closed';
  updatedAt: number;
}

interface StoredSosEvent extends z.infer<typeof sosEventSchema> {
  userId: string;
  receivedAt: number;
}

const checkinSessionSchema = z.object({
  id: z.string().min(1).max(100),
  intervalMinutes: z.number().int().min(1).max(480),
  stationaryDetectionEnabled: z.boolean(),
  autoEscalateConsent: z.boolean(),
  consentAcceptedAt: z.number().finite().nullable(),
  locationSharingEnabled: z.boolean(),
  state: z.enum([
    'idle',
    'monitoring',
    'reminder_pending',
    'safe',
    'help_requested',
    'cancelled',
    'escalating',
    'escalated',
    'failed',
  ]),
  startedAt: z.number().finite(),
});

const checkinSessionPatchSchema = z.object({
  state: z
    .enum([
      'idle',
      'monitoring',
      'reminder_pending',
      'safe',
      'help_requested',
      'cancelled',
      'escalating',
      'escalated',
      'failed',
    ])
    .optional(),
  missedCount: z.number().int().min(0).max(100).optional(),
});

const checkinEscalationSchema = z.object({
  id: z.string().min(1).max(100),
  sessionId: z.string().min(1).max(100),
  timestamp: z.number().finite(),
  triggerReason: z.enum(['help_requested', 'missed_checkin_auto_escalation']),
  status: z.enum([
    'requested',
    'handoff_opened',
    'queued',
    'sent',
    'delivered',
    'failed',
    'unknown',
  ]),
  recipientCount: z.number().int().min(0).max(50),
  locationShared: z.boolean(),
});

interface StoredCheckinSession extends z.infer<typeof checkinSessionSchema> {
  userId: string;
  missedCount: number;
  updatedAt: number;
}

interface StoredCheckinEscalation extends z.infer<typeof checkinEscalationSchema> {
  userId: string;
  receivedAt: number;
}

export interface TokenVerifier {
  verifyIdToken: (token: string) => Promise<{ uid: string }>;
}

function getFirebaseTokenVerifier(customVerifier?: TokenVerifier): TokenVerifier | null {
  if (customVerifier) return customVerifier;
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.GOOGLE_CLOUD_PROJECT?.trim();
  if (!projectId && getAdminApps().length === 0) {
    return null;
  }
  try {
    const app = getAdminApps().length > 0 ? getAdminApps()[0] : initializeAdminApp({ projectId });
    const auth = getAdminAuth(app);
    return {
      verifyIdToken: async (token: string) => {
        const decoded = await auth.verifyIdToken(token);
        return { uid: decoded.uid };
      },
    };
  } catch {
    return null;
  }
}

async function resolveAuthenticatedUserId(
  req: Request,
  res: Response,
  verifier?: TokenVerifier,
): Promise<string | null> {
  const authHeader = String(req.header('authorization') ?? '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    const tokenVerifier = getFirebaseTokenVerifier(verifier);
    if (!token || !tokenVerifier) {
      res.status(401).json({ error: 'Firebase token verification unavailable or token missing.' });
      return null;
    }
    try {
      const decoded = await tokenVerifier.verifyIdToken(token);
      if (!decoded?.uid) {
        res.status(401).json({ error: 'Invalid Firebase ID token.' });
        return null;
      }
      return decoded.uid;
    } catch {
      res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
      return null;
    }
  }

  // Never trust unverified x-user-id in production
  if (process.env.NODE_ENV === 'production') {
    res.status(401).json({ error: 'Authorization Bearer token is required.' });
    return null;
  }

  const devUserId = String(req.header('x-user-id') ?? '').trim();
  if (!devUserId) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  return devUserId;
}

export function createApiRouter(options?: { tokenVerifier?: TokenVerifier }): express.Router {
  const router = express.Router();
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const sosEventsStore: StoredSosEvent[] = [];
  const incidentsStore = new Map<string, StoredIncident>();
  const checkinSessionsStore = new Map<string, StoredCheckinSession>();
  const checkinEscalationsStore: StoredCheckinEscalation[] = [];

  // Security headers + per-IP rate limiting for /api/*
  router.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > 120) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }
    next();
  });

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      projectNumber: process.env.GOOGLE_CLOUD_PROJECT_NUMBER ?? null,
      googleApiConfigured: Boolean(process.env.GOOGLE_API_KEY),
    });
  });

  router.get('/sos/events', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const items = sosEventsStore.filter((e) => e.userId === userId).slice(0, 50);
    res.json({ events: items });
  });

  router.post('/sos/events', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const parsed = sosEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid SOS event payload.', issues: parsed.error.issues });
      return;
    }
    const existing = sosEventsStore.find((e) => e.id === parsed.data.id && e.userId === userId);
    if (existing) {
      res.status(200).json({ event: existing, deduplicated: true });
      return;
    }
    const stored: StoredSosEvent = {
      ...parsed.data,
      userId,
      receivedAt: Date.now(),
    };
    sosEventsStore.unshift(stored);
    res.status(201).json({ event: stored, deduplicated: false });
  });

  router.get('/incidents', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const items = Array.from(incidentsStore.values())
      .filter((inc) => inc.reportedBy === userId)
      .sort((a, b) => b.createdAt - a.createdAt);
    res.json({ incidents: items });
  });

  router.post('/incidents', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const parsed = incidentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid incident payload.', issues: parsed.error.issues });
      return;
    }
    if (parsed.data.reportedBy !== userId) {
      res.status(403).json({ error: 'Cannot submit incident for another user.' });
      return;
    }
    const stored: StoredIncident = {
      ...parsed.data,
      status: 'synced',
      updatedAt: Date.now(),
    };
    incidentsStore.set(stored.id, stored);
    res.status(201).json({ incident: stored });
  });

  router.patch('/incidents/:id', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const existing = incidentsStore.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    if (existing.reportedBy !== userId) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const parsed = incidentPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload.', issues: parsed.error.issues });
      return;
    }
    const updated: StoredIncident = {
      ...existing,
      ...parsed.data,
      updatedAt: Date.now(),
    };
    incidentsStore.set(updated.id, updated);
    res.json({ incident: updated });
  });

  router.delete('/incidents/:id', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const existing = incidentsStore.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    if (existing.reportedBy !== userId) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    incidentsStore.delete(req.params.id);
    res.json({ deleted: true, id: req.params.id });
  });

  // Safe Check-In sessions & escalations (in-memory; x-user-id is temporary until Firebase Auth in Phase 9)
  router.get('/checkin/sessions', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const sessions = Array.from(checkinSessionsStore.values())
      .filter((s) => s.userId === userId)
      .sort((a, b) => b.startedAt - a.startedAt);
    res.json({ sessions });
  });

  router.post('/checkin/sessions', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const parsed = checkinSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid check-in session payload.', issues: parsed.error.issues });
      return;
    }
    const stored: StoredCheckinSession = {
      ...parsed.data,
      userId,
      missedCount: 0,
      updatedAt: Date.now(),
    };
    checkinSessionsStore.set(stored.id, stored);
    res.status(201).json({ session: stored });
  });

  router.patch('/checkin/sessions/:id', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const existing = checkinSessionsStore.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Check-in session not found.' });
      return;
    }
    if (existing.userId !== userId) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const parsed = checkinSessionPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid session update payload.', issues: parsed.error.issues });
      return;
    }
    const updated: StoredCheckinSession = {
      ...existing,
      ...parsed.data,
      updatedAt: Date.now(),
    };
    checkinSessionsStore.set(updated.id, updated);
    res.json({ session: updated });
  });

  router.get('/checkin/escalations', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const escalations = checkinEscalationsStore.filter((e) => e.userId === userId).slice(0, 50);
    res.json({ escalations });
  });

  router.post('/checkin/escalations', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req, res, options?.tokenVerifier);
    if (!userId) return;
    const parsed = checkinEscalationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid escalation payload.', issues: parsed.error.issues });
      return;
    }
    const duplicate = checkinEscalationsStore.find(
      (e) => e.id === parsed.data.id && e.userId === userId,
    );
    if (duplicate) {
      res.status(200).json({ escalation: duplicate, deduplicated: true });
      return;
    }
    const stored: StoredCheckinEscalation = {
      ...parsed.data,
      userId,
      receivedAt: Date.now(),
    };
    checkinEscalationsStore.unshift(stored);
    res.status(201).json({ escalation: stored, deduplicated: false });
  });

  const nearbyCache = new Map<
    string,
    {
      expiresAt: number;
      payload: {
        source: string;
        radiusMeters?: number;
        projectNumber: string | null;
        cached?: boolean;
        retrievedAt?: number;
        emptyReason?: string;
        places: NearbyPlaceDto[];
      };
    }
  >();

  router.get('/nearby-help', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const rawRadius = Number(req.query.radius);
    const radiusMeters =
      Number.isFinite(rawRadius) && rawRadius >= 1000 && rawRadius <= 25000
        ? rawRadius
        : DEFAULT_SEARCH_RADIUS_METERS;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({
        error: 'Valid lat and lng query parameters are required.',
        code: 'LOCATION_INVALID',
      });
      return;
    }

    const cacheKey = `${lat.toFixed(3)}:${lng.toFixed(3)}:${radiusMeters}`;
    const cached = nearbyCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ ...cached.payload, cached: true });
      return;
    }

    const apiKey = process.env.GOOGLE_API_KEY?.trim();
    const projectNumber = process.env.GOOGLE_CLOUD_PROJECT_NUMBER?.trim();
    const retrievedAt = Date.now();

    if (apiKey && !apiKey.startsWith('MY_')) {
      const gPlaces = await fetchFromGooglePlaces(lat, lng, radiusMeters, apiKey, projectNumber);
      if (gPlaces !== null && gPlaces.length > 0) {
        const payload = {
          source: 'google_places',
          radiusMeters,
          projectNumber: projectNumber ?? null,
          cached: false,
          retrievedAt,
          places: gPlaces,
        };
        nearbyCache.set(cacheKey, { expiresAt: Date.now() + 120_000, payload });
        res.json(payload);
        return;
      }
    }

    try {
      const osmPlaces = await fetchFromOverpass(lat, lng, radiusMeters);
      const payload = {
        source: 'openstreetmap',
        radiusMeters,
        projectNumber: projectNumber ?? null,
        cached: false,
        retrievedAt,
        emptyReason: osmPlaces.length === 0 ? 'NO_NEARBY_RESULTS' : undefined,
        places: osmPlaces,
      };
      if (osmPlaces.length > 0) {
        nearbyCache.set(cacheKey, { expiresAt: Date.now() + 120_000, payload });
      }
      res.json(payload);
      return;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : '';
      const code = errMsg.includes('429')
        ? 'PROVIDER_RATE_LIMITED'
        : errMsg.toLowerCase().includes('abort') || errMsg.toLowerCase().includes('timeout')
          ? 'PROVIDER_TIMEOUT'
          : 'PROVIDER_UNAVAILABLE';
      res.status(503).json({
        error: 'Unable to load nearby locations right now. Please try again.',
        code,
      });
    }
  });

  const fakeCallReplySchema = z.object({
    language: z.enum(['en', 'te', 'hi', 'mr']),
    callerName: z.string().trim().min(1).max(60),
    voiceGender: z.enum(['female', 'male']).optional(),
    userUtterance: z.string().trim().min(1).max(400),
    history: z
      .array(
        z.object({
          speaker: z.enum(['caller', 'user', 'system']),
          text: z.string().max(400),
        }),
      )
      .max(12)
      .optional(),
  });

  router.post('/fakecall/reply', async (req: Request, res: Response) => {
    const parsed = fakeCallReplySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid fake call request', fallback: true });
      return;
    }

    const aiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
    if (!aiKey) {
      res.status(503).json({ error: 'AI provider not configured', fallback: true });
      return;
    }

    const { language, callerName, voiceGender = 'female', userUtterance, history = [] } = parsed.data;
    const langName =
      language === 'te' ? 'Telugu' : language === 'hi' ? 'Hindi' : language === 'mr' ? 'Marathi' : 'English';
    const historyBlock = history
      .map((h) => `${h.speaker === 'caller' ? callerName : 'User'}: ${h.text}`)
      .join('\n');
    const prompt = [
      `You are ${callerName}, a ${voiceGender} family member or close friend on a casual, natural phone call.`,
      `Reply strictly in ${langName} in 1-2 short natural sentences (under 25 words).`,
      'Keep the tone warm and everyday (e.g., asking about meals, day, work, commute, plans) unless the user sounds worried or mentions danger, in which case gently offer calm guidance.',
      'Never repeat previous questions from the conversation history.',
      historyBlock ? `Conversation so far:\n${historyBlock}` : '',
      `User just said: ${userUtterance}`,
      `${callerName}:`,
    ]
      .filter(Boolean)
      .join('\n');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    try {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(aiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 80, temperature: 0.7 },
          }),
          signal: controller.signal,
        },
      );
      if (!geminiRes.ok) {
        res.status(503).json({ error: 'AI upstream unavailable', fallback: true });
        return;
      }
      const data = (await geminiRes.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!reply) {
        res.status(503).json({ error: 'Empty AI response', fallback: true });
        return;
      }
      res.json({ reply, mode: 'online' });
    } catch {
      res.status(503).json({ error: 'AI timeout or network error', fallback: true });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  router.use(
    '/incidents',
    createIncidentCommRouter((req, res) =>
      resolveAuthenticatedUserId(req, res, options?.tokenVerifier),
    ),
  );

  router.use(
    '/community',
    createCommunityRouter((req, res) =>
      resolveAuthenticatedUserId(req, res, options?.tokenVerifier),
    ),
  );

  router.use(
    '/radar',
    createRadarRouter((req, res) =>
      resolveAuthenticatedUserId(req, res, options?.tokenVerifier),
    ),
  );

  router.get('/privacy', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(PRIVACY_HTML);
  });

  router.get('/terms', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(TERMS_HTML);
  });

  router.get('/release/latest', (_req: Request, res: Response) => {
    try {
      const metaPath = path.resolve(process.cwd(), 'src/constants/release.json');
      if (!fs.existsSync(metaPath)) {
        res.status(404).json({ error: 'Release metadata not found' });
        return;
      }
      const metadata = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Record<string, unknown>;
      res.setHeader('Cache-Control', 'no-cache');
      res.json(metadata);
    } catch {
      res.status(500).json({ error: 'Failed to load release metadata' });
    }
  });

  router.get('/download/latest.apk', (_req: Request, res: Response) => {
    const releaseApk = path.resolve(
      process.cwd(),
      'release-dist/Surakshak-v1.0-universal-release.apk',
    );
    if (!fs.existsSync(releaseApk)) {
      res.status(404).json({ error: 'Signed universal release APK not found' });
      return;
    }
    const metaPath = path.resolve(process.cwd(), 'src/constants/release.json');
    let fileName = 'Surakshak-universal-release.apk';
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { apkFileName?: string };
        if (meta.apkFileName) fileName = meta.apkFileName;
      } catch {
        // use default filename
      }
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.sendFile(releaseApk);
  });

  return router;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', createApiRouter());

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

if (!process.env.VITEST) {
  void startServer();
}
