import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { MapScreen } from '@/components/screens/MapScreen';
import { fetchRealNearbyHelpPlaces } from '@/services/location.service';
import { useLocationStore } from '@/stores/location.store';

describe('Real GPS & MapScreen Nearby Help', () => {
  beforeEach(() => {
    useLocationStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('never uses fake Mumbai fallback coordinates when GPS permission is denied', () => {
    useLocationStore.getState().setGpsStatus('permission_denied', 'Permission denied');
    render(<MapScreen />);

    expect(screen.getByTestId('map-gps-status')).toHaveTextContent('Location Permission Denied');
    expect(screen.queryByTestId('map-gps-status')).not.toHaveTextContent('19.0760');
    expect(screen.queryByTestId('user-location-marker')).not.toBeInTheDocument();
  });

  it('shows live GPS coordinates and accuracy and recenters using fresh geolocation', async () => {
    useLocationStore.getState().setCurrentLocation(
      { latitude: 28.6139, longitude: 77.209, accuracy: 12, timestamp: Date.now() },
      'live_gps',
    );

    const mockGetCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: 28.6205,
          longitude: 77.215,
          accuracy: 6,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
        },
        timestamp: Date.now(),
      } as GeolocationPosition);
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: mockGetCurrentPosition,
        watchPosition: vi.fn(() => 1),
        clearWatch: vi.fn(),
      },
    });

    render(<MapScreen />);
    expect(screen.getByTestId('map-gps-status')).toHaveTextContent('Live GPS: 28.6139, 77.2090 (±12 m)');
    expect(screen.getByTestId('user-location-marker')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('recenter-map-button'));
    await waitFor(() => {
      expect(screen.getByTestId('map-gps-status')).toHaveTextContent(
        'Live GPS: 28.6205, 77.2150 (±6 m)',
      );
    });
  });

  it('fetches real Overpass API emergency facilities, sorts by distance, and handles errors with retry', async () => {
    useLocationStore.getState().setCurrentLocation(
      { latitude: 12.9716, longitude: 77.5946, accuracy: 10, timestamp: Date.now() },
      'live_gps',
    );

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            elements: [
              {
                id: 101,
                type: 'node',
                lat: 12.975,
                lon: 77.599,
                tags: { amenity: 'hospital', name: 'Bowring Hospital', opening_hours: '24/7' },
              },
              {
                id: 102,
                type: 'node',
                lat: 12.972,
                lon: 77.595,
                tags: { amenity: 'police', name: 'Cubbon Park Police Station', phone: '100' },
              },
            ],
          }),
          { status: 200 },
        ),
      );

    render(<MapScreen defaultOpenHelp />);

    await waitFor(() => {
      expect(screen.getByText('Cubbon Park Police Station')).toBeInTheDocument();
      expect(screen.getByText('Bowring Hospital')).toBeInTheDocument();
    });

    const directionsLinks = screen.getAllByRole('link', { name: /Directions to/i });
    expect(directionsLinks[0]).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&origin=12.9716,77.5946&destination=12.972,77.595',
    );

    // Direct service test when all providers return HTTP 503
    fetchMock.mockResolvedValue(new Response('Server Error', { status: 503 }));
    await expect(fetchRealNearbyHelpPlaces(12.9716, 77.5946)).rejects.toThrow(
      /HTTP 503|Unable to load/i,
    );
  });
});
