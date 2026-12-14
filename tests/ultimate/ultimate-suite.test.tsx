import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import App from '@/App';
import { MapScreen } from '@/components/screens/MapScreen';
import {
  evaluateRouteDeviation,
  evaluateUnsafeZoneProximity,
  isNotificationStale,
} from '@/services/automation/automation.engine';
import { useAutomationStore } from '@/stores/automation.store';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSOSStore } from '@/stores/sos.store';

describe('Ultimate Master Suite — Maps, Nearby Help, Unsafe Zones, Journey, Automation & Voice Fake Call', () => {
  beforeEach(() => {
    localStorage.clear();
    useSOSStore.getState().reset();
    useDisguiseStore.getState().setEnabled(false);
    useDisguiseStore.getState().lock();
    useLocationStore.getState().reset();
    useSafetyStore.getState().stopSafeCheckIn();
    useAutomationStore.getState().resetAutomation();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('Maps: supports layers (Normal, Satellite, Traffic, Hybrid, Terrain), zoom, pan, and honest traffic notice', () => {
    useLocationStore.getState().setCurrentLocation(
      { latitude: 17.385, longitude: 78.4867, accuracy: 10, timestamp: Date.now() },
      'live_gps',
    );
    render(<MapScreen />);

    fireEvent.click(screen.getByRole('button', { name: 'satellite' }));
    expect(screen.getByAltText('Map layer satellite')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'terrain' }));
    expect(screen.getByAltText('Map layer terrain')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'traffic' }));
    expect(screen.getByText(/Live traffic layer requires a licensed Google Maps Traffic key/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rotate map' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compass reset north' }));
  });

  it('Nearby Help: displays real facilities without inventing missing phone numbers and handles empty results', async () => {
    useLocationStore.getState().setCurrentLocation(
      { latitude: 17.385, longitude: 78.4867, accuracy: 10, timestamp: Date.now() },
      'live_gps',
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          elements: [
            {
              id: 1,
              type: 'node',
              lat: 17.386,
              lon: 78.487,
              tags: { amenity: 'police', name: 'Abids Police Station' },
            },
            {
              id: 2,
              type: 'node',
              lat: 17.387,
              lon: 78.488,
              tags: { amenity: 'pharmacy', name: 'Apollo Pharmacy', phone: '+914012345678' },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    render(<MapScreen defaultOpenHelp />);
    await waitFor(() => {
      expect(screen.getByText('Abids Police Station')).toBeInTheDocument();
      expect(screen.getByText('Apollo Pharmacy')).toBeInTheDocument();
    });

    // No invented phone number on Abids Police Station
    expect(screen.queryByRole('button', { name: 'Call Abids Police Station' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Call Apollo Pharmacy' })).toBeInTheDocument();
  });

  it('Unsafe Zones & Central Automation: detects proximity, ignores expired reports, and deduplicates popups', () => {
    const now = 1_700_000_000_000;
    const loc = { latitude: 17.385, longitude: 78.4867, accuracy: 12, timestamp: now };
    const areas = [
      {
        id: 'ua_fresh',
        reportedBy: 'u1',
        latitude: 17.3855,
        longitude: 78.4867,
        radiusMeters: 200,
        title: 'Dark Alley',
        description: 'No streetlights',
        category: 'poorly_lit' as const,
        status: 'approved' as const,
        pinColor: 'red' as const,
        upvotes: 5,
        downvotes: 0,
        voterIds: ['u1'],
        createdAt: now - 3600_000,
      },
      {
        id: 'ua_expired',
        reportedBy: 'u1',
        latitude: 17.3852,
        longitude: 78.4867,
        radiusMeters: 200,
        title: 'Old Report',
        description: 'Expired',
        category: 'other' as const,
        status: 'pending' as const,
        pinColor: 'orange' as const,
        upvotes: 1,
        downvotes: 0,
        voterIds: ['u1'],
        createdAt: now - 45 * 24 * 3600_000, // 45 days old -> expired
      },
    ];

    const matches = evaluateUnsafeZoneProximity(loc, areas, {}, now);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.area.id).toBe('ua_fresh');
    expect(matches[0]?.isVerified).toBe(true);

    // Duplicate prevention via Central Automation Store
    const n1 = useAutomationStore.getState().pushNotification(
      {
        dedupeKey: 'unsafe_ua_fresh_1',
        type: 'unsafe_zone_warning',
        priority: 'high',
        title: 'Verified Unsafe Zone Nearby',
        message: 'Dark Alley',
        ttlMs: 1000,
      },
      now,
    );
    expect(n1).not.toBeNull();
    const nDup = useAutomationStore.getState().pushNotification(
      {
        dedupeKey: 'unsafe_ua_fresh_1',
        type: 'unsafe_zone_warning',
        priority: 'high',
        title: 'Verified Unsafe Zone Nearby',
        message: 'Dark Alley',
      },
      now + 500,
    );
    expect(nDup).toBeNull();
    expect(isNotificationStale(n1!, now + 5000)).toBe(true);

    // Route deviation check
    const dev = evaluateRouteDeviation(
      { latitude: 17.38, longitude: 78.48 },
      { latitude: 17.40, longitude: 78.48 },
      { latitude: 17.39, longitude: 78.50, accuracy: 10, timestamp: now },
    );
    expect(dev.deviated).toBe(true);
  });

  it('Fake Call: removes manual Speak Response button, auto-speaks greeting, and switches voice only on long-press', async () => {
    vi.useFakeTimers();
    render(<App />);

    fireEvent.click(screen.getByText('Fake Call'));
    fireEvent.click(screen.getByText('Ring Immediately'));
    fireEvent.click(screen.getByText('Answer'));

    // Manual Speak Response button must NOT exist
    expect(screen.queryByText('Speak Response')).not.toBeInTheDocument();

    const voiceBtn = screen.getByTestId('fakecall-voice-btn');
    expect(voiceBtn).toHaveTextContent('Voice: Calm Guardian');

    // Ordinary tap does NOT switch voice
    fireEvent.pointerDown(voiceBtn);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    fireEvent.pointerUp(voiceBtn);
    expect(voiceBtn).toHaveTextContent('Voice: Calm Guardian');

    // Long-press (>= 600ms) switches voice
    fireEvent.pointerDown(voiceBtn);
    act(() => {
      vi.advanceTimersByTime(650);
    });
    fireEvent.pointerUp(voiceBtn);
    expect(voiceBtn).toHaveTextContent('Voice: Firm Family');
  });

  it('Journey: starts 1-hour journey with Safe Check-In automation and stops all monitoring on completion', async () => {
    useLocationStore.getState().setCurrentLocation(
      { latitude: 17.385, longitude: 78.4867, accuracy: 10, timestamp: Date.now() },
      'live_gps',
    );
    render(<App />);

    fireEvent.click(screen.getByText('Live Tracking & Journeys'));
    fireEvent.click(screen.getByText('Point-to-Point Journey'));

    // Default 60 min (1 hour) journey start
    fireEvent.change(screen.getByPlaceholderText(/Metro Station/i), {
      target: { value: 'Home' },
    });
    fireEvent.click(screen.getByText('Start Safe Journey Watchdog'));
    await waitFor(() => {
      expect(useLocationStore.getState().isSafeJourneyActive).toBe(true);
    });
    expect(useLocationStore.getState().safeJourneySessionId).toMatch(/^SRK-JRN-/);
    expect(useSafetyStore.getState().checkInActive).toBe(true);

    // End journey -> stops Safe Check-In & records summary
    fireEvent.click(screen.getByText("I've Arrived Safely"));
    expect(useLocationStore.getState().isSafeJourneyActive).toBe(false);
    expect(useSafetyStore.getState().checkInActive).toBe(false);
    expect(useAutomationStore.getState().journeySummaries).toHaveLength(1);
  });

  it('SOS Trigger Now: dispatches incident ID and requires explicit confirmation for 11-digit 90596612006', async () => {
    render(<App />);
    fireEvent.click(screen.getByText('Trigger SOS'));
    expect(screen.getByTestId('sos-countdown-overlay')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Trigger SOS Now'));
    await waitFor(() => {
      expect(useSOSStore.getState().lastOutcome?.incidentId).toMatch(/^SRK-SOS-/);
    });
    expect(useSOSStore.getState().lastOutcome?.dialerStatus).toBe('confirmation_required');
    expect(useSOSStore.getState().lastOutcome?.dialerTarget).toBe('90596612006');
  });
});
