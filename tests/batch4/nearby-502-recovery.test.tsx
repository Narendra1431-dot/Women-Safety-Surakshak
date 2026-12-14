import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MapScreen } from '@/components/screens/MapScreen';
import {
  clearNearbyHelpCache,
  fetchRealNearbyHelpPlaces,
} from '@/services/location.service';
import { useLocationStore } from '@/stores/location.store';

describe('Bug 13 — Nearby Help HTTP 502 Recovery & Surrounding Locations', () => {
  beforeEach(() => {
    clearNearbyHelpCache();
    useLocationStore.setState({
      currentLocation: { latitude: 17.385, longitude: 78.486, accuracy: 10, timestamp: Date.now() },
      gpsStatus: 'active',
    });
    vi.restoreAllMocks();
  });

  it('recovers from /api/nearby-help HTTP 502 and primary Overpass 502 using secondary mirror', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/nearby-help')) {
        return new Response(JSON.stringify({ error: 'Upstream 502' }), {
          status: 502,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (String(url).includes('overpass-api.de')) {
        return new Response('Bad Gateway', { status: 502 });
      }
      return new Response(
        JSON.stringify({
          elements: [
            {
              id: 501,
              type: 'node',
              lat: 17.387,
              lon: 78.488,
              tags: { amenity: 'hospital', name: 'Osmania General Hospital' },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const places = await fetchRealNearbyHelpPlaces(17.385, 78.486);
    expect(places).toHaveLength(1);
    expect(places[0].name).toBe('Osmania General Hospital');
  });

  it('displays Surrounding Locations heading and masks raw HTTP 502 errors with friendly retry UI', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('Bad Gateway', { status: 502 })),
    );

    render(<MapScreen defaultOpenHelp />);

    expect(screen.getByRole('heading', { name: 'Surrounding Locations' })).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByText('Unable to load nearby locations right now. Please try again.'),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/HTTP 502/i)).not.toBeInTheDocument();
  });
});
