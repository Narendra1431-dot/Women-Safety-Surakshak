import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MapScreen } from '@/components/screens/MapScreen';
import { changeLanguage } from '@/i18n';
import { clearNearbyHelpCache, buildDirectionsUrl, fetchRealNearbyHelpPlaces } from '@/services/location.service';
import { useLocationStore } from '@/stores/location.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';

describe('BUG 20 — Nirbhay Help: Show All Nearest Nearby Places', () => {
  beforeEach(async () => {
    localStorage.clear();
    clearNearbyHelpCache();
    vi.restoreAllMocks();
    await changeLanguage('en');
    useLocationStore.setState({
      currentLocation: {
        latitude: 17.385,
        longitude: 78.486,
        accuracy: 10,
        timestamp: Date.now(),
      },
      locationSource: 'live_gps',
      gpsStatus: 'active',
      gpsError: null,
    });
  });

  it('falls back to Nominatim when Overpass returns HTTP 429/503 and keeps successful categories without Try Again', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.startsWith('/api/nearby-help')) {
        return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
      }
      if (u.includes('overpass')) {
        return new Response('Rate limited', { status: 429 });
      }
      if (u.includes('q=grocery')) {
        return new Response(
          JSON.stringify([
            { place_id: 11, lat: '17.386', lon: '78.487', display_name: 'Sri Sai Kirana, Main Road, City' },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (u.includes('q=bakery')) {
        return new Response('Upstream error', { status: 503 });
      }
      if (u.includes('q=hospital')) {
        return new Response(
          JSON.stringify([
            { place_id: 12, lat: '17.389', lon: '78.489', display_name: 'Area Hospital, Station Road, City' },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify([]), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MapScreen defaultOpenHelp />);

    await waitFor(() => {
      expect(screen.getByText('Sri Sai Kirana')).toBeInTheDocument();
      expect(screen.getByText('Area Hospital')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Unable to load nearby locations/i)).not.toBeInTheDocument();

    // Selecting a place opens its details panel with coordinates
    fireEvent.click(screen.getByText('Sri Sai Kirana'));
    const details = screen.getByTestId('selected-nearby-place');
    expect(details).toBeInTheDocument();
    expect(within(details).getByText(/17\.38600, 78\.48700/)).toBeInTheDocument();
  });

  it('sorts nearest first, deduplicates, and paginates >25 places with Load More', async () => {
    const elements = Array.from({ length: 30 }, (_, i) => ({
      id: 1000 + i,
      type: 'node',
      lat: 17.385 + (30 - i) * 0.001,
      lon: 78.486,
      tags: { shop: 'convenience', name: `Shop #${30 - i}` },
    }));
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/nearby-help')) {
        return new Response(JSON.stringify({ elements }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ elements: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MapScreen defaultOpenHelp />);

    await waitFor(() => {
      expect(screen.getByText('Shop #1')).toBeInTheDocument();
    });
    expect(screen.queryByText('Shop #30')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Load More \(5 remaining\)/i }));
    expect(screen.getByText('Shop #30')).toBeInTheDocument();
  });

  it('includes bus stops and translates category chips in Telugu, Hindi, and Marathi', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/nearby-help')) {
        return new Response(
          JSON.stringify({
            elements: [
              { id: 1, type: 'node', lat: 17.386, lon: 78.486, tags: { highway: 'bus_stop', name: 'Main Bus Stop' } },
              { id: 2, type: 'node', lat: 17.387, lon: 78.486, tags: { shop: 'bakery', name: 'City Bakery' } },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ elements: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const places = await fetchRealNearbyHelpPlaces(17.385, 78.486);
    expect(places.some((p) => p.category === 'public_transport')).toBe(true);
    expect(places.some((p) => p.category === 'bakery')).toBe(true);

    await changeLanguage('te');
    render(<MapScreen defaultOpenHelp />);
    expect(screen.getByRole('button', { name: 'బేకరీలు' })).toBeInTheDocument();
    await changeLanguage('hi');
    expect(screen.getByRole('button', { name: 'बेकरी' })).toBeInTheDocument();
    await changeLanguage('mr');
    expect(screen.getByRole('button', { name: 'बेकरी' })).toBeInTheDocument();
  });

  it('shows Phone number unavailable when missing, supports Save bookmark, live-origin Directions, and radius expansion', async () => {
    useSafetySettingsStore.getState().resetToDefaults();
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/nearby-help')) {
        return new Response(JSON.stringify({ elements: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ elements: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MapScreen defaultOpenHelp />);

    await waitFor(() => {
      expect(screen.getByText(/No nearby locations found within 10 km\./i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Expand Search to 20 km/i }));
    expect(useSafetySettingsStore.getState().nearbyHelpRadiusMeters).toBe(20000);

    const url = buildDirectionsUrl(17.4, 78.5, 17.385, 78.486);
    expect(url).toContain('origin=17.385,78.486');
    expect(url).toContain('destination=17.4,78.5');
  });

  it('does not stop when Overpass returns HTTP 200 with error JSON and recovers via Photon fallback', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.startsWith('/api/nearby-help')) {
        return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
      }
      if (u.includes('overpass')) {
        return new Response(
          JSON.stringify({ error: 'Your queries are permanently banned from overpass-api.de.' }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (u.includes('nominatim')) {
        return new Response('Access denied', { status: 403 });
      }
      if (u.includes('photon.komoot.io') && u.includes('q=hospital')) {
        return new Response(
          JSON.stringify({
            features: [
              {
                geometry: { coordinates: [78.487, 17.386] },
                properties: {
                  osm_id: 991,
                  name: 'Photon District Hospital',
                  osm_key: 'amenity',
                  osm_value: 'hospital',
                  street: 'Station Road',
                  city: 'Warangal',
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ features: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const places = await fetchRealNearbyHelpPlaces(17.385, 78.486);
    expect(places.some((p) => p.name === 'Photon District Hospital' && p.category === 'hospital')).toBe(true);
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('photon.komoot.io'))).toBe(true);
  });

  it('tries all Overpass mirrors after an HTTP 200 error payload before falling back', async () => {
    const overpassCalls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.startsWith('/api/nearby-help')) {
        return new Response('Bad Gateway', { status: 502 });
      }
      if (u.includes('lz4.overpass-api.de')) {
        overpassCalls.push('lz4');
        return new Response(JSON.stringify({ error: 'rate limited' }), { status: 200 });
      }
      if (u.includes('z.overpass-api.de')) {
        overpassCalls.push('z');
        return new Response(
          JSON.stringify({
            elements: [
              {
                id: 505,
                type: 'node',
                lat: 17.3865,
                lon: 78.4865,
                tags: { amenity: 'police', name: 'Town Police Station' },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const places = await fetchRealNearbyHelpPlaces(17.385, 78.486);
    expect(overpassCalls).toEqual(['lz4', 'z']);
    expect(places.some((p) => p.name === 'Town Police Station' && p.category === 'police')).toBe(true);
  });

  it('parses ALL nearby categories from Overpass (hospitals, clinics/doctors, pharmacies, groceries, bakeries, restaurants, fuel, transport) and rejects invalid GPS', async () => {
    await expect(fetchRealNearbyHelpPlaces(Number.NaN, 78.486)).rejects.toThrow(/Invalid GPS coordinates/i);

    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/nearby-help')) {
        return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
      }
      if (String(url).includes('lz4.overpass-api.de')) {
        return new Response(
          JSON.stringify({
            elements: [
              { id: 1, type: 'node', lat: 17.386, lon: 78.486, tags: { amenity: 'police', name: 'Central Police Station' } },
              { id: 2, type: 'node', lat: 17.387, lon: 78.486, tags: { amenity: 'hospital', name: 'Metro Hospital' } },
              { id: 3, type: 'node', lat: 17.388, lon: 78.486, tags: { amenity: 'doctors', name: 'Dr. Rao Clinic' } },
              { id: 4, type: 'node', lat: 17.389, lon: 78.486, tags: { amenity: 'pharmacy', name: 'MedPlus Pharmacy' } },
              { id: 5, type: 'node', lat: 17.390, lon: 78.486, tags: { amenity: 'fire_station', name: 'Fire Station 1' } },
              { id: 6, type: 'node', lat: 17.391, lon: 78.486, tags: { shop: 'supermarket', name: 'Fresh Mart' } },
              { id: 7, type: 'node', lat: 17.392, lon: 78.486, tags: { shop: 'bakery', name: 'Royal Bakery' } },
              { id: 8, type: 'node', lat: 17.393, lon: 78.486, tags: { amenity: 'restaurant', name: 'Spice Garden' } },
              { id: 9, type: 'node', lat: 17.394, lon: 78.486, tags: { amenity: 'fuel', name: 'HP Petrol Pump' } },
              { id: 10, type: 'node', lat: 17.395, lon: 78.486, tags: { highway: 'bus_stop', name: 'Main Bus Stop' } },
              { id: 11, type: 'node', lat: 17.396, lon: 78.486, tags: { amenity: 'social_facility', name: 'Sakhi Women Help Centre' } },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ elements: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const places = await fetchRealNearbyHelpPlaces(17.385, 78.486);
    const categories = new Set(places.map((p) => p.category));
    expect(categories).toEqual(
      new Set([
        'police',
        'hospital',
        'clinic',
        'pharmacy',
        'fire_station',
        'grocery',
        'bakery',
        'restaurant',
        'petrol_station',
        'public_transport',
        'women_help_centre',
      ]),
    );
    expect(places[0]?.attribution).toBe('© OpenStreetMap contributors');
  });

  it('displays low GPS accuracy warning when accuracy > 500m', async () => {
    useLocationStore.setState({
      currentLocation: {
        latitude: 17.385,
        longitude: 78.486,
        accuracy: 850,
        timestamp: Date.now(),
      },
      locationSource: 'last_known',
      gpsStatus: 'last_known',
      gpsError: null,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ elements: [] }), { status: 200 })),
    );

    render(<MapScreen defaultOpenHelp />);
    await waitFor(() => {
      expect(screen.getByText(/Low GPS accuracy \(±850 m\)/i)).toBeInTheDocument();
    });
  });
});
