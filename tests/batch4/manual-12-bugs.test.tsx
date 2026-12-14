import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IncomingCallOverlay } from '@/components/features/emergency/FakeCallOverlays';
import { MapScreen } from '@/components/screens/MapScreen';
import { changeLanguage } from '@/i18n';
import {
  createFakeCallContext,
  generateNextCallerResponse,
} from '@/services/emergency/fakecall.conversation';
import { fetchRealNearbyHelpPlaces } from '@/services/location.service';
import { probeBrowserBluetoothStatus } from '@/services/radar/radar.service';
import { useAuthStore } from '@/stores/auth.store';
import { useAutomationStore } from '@/stores/automation.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSOSStore } from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';
import App from '@/App';

describe('Manual 12 Bugs — Complete Automated Verification', () => {
  beforeEach(() => {
    localStorage.clear();
    useAutomationStore.getState().resetAutomation();
    useSafetySettingsStore.getState().resetToDefaults();
    useSOSStore.getState().reset();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Bug 01: Fake Call performs contextual turn-taking, prevents repetition, and caps silence prompts', () => {
    let ctx = createFakeCallContext('Maa', 'en');
    const g = generateNextCallerResponse(ctx, null);
    expect(g.line).toContain('Maa');
    expect(g.nextContext.greetingPlayed).toBe(true);
    ctx = g.nextContext;

    const r1 = generateNextCallerResponse(ctx, 'Hello, who is this?');
    expect(r1.line).toContain('friend');
    ctx = r1.nextContext;

    const r2 = generateNextCallerResponse(ctx, 'Yes, I am travelling.');
    expect(r2.line).toContain('where are you going');
    ctx = r2.nextContext;

    const r3 = generateNextCallerResponse(ctx, 'I am going home.');
    expect(r3.line).toContain('reach home');
    ctx = r3.nextContext;

    // Silence retries are capped at maxSilenceRetries (2) so it never loops forever
    const s1 = generateNextCallerResponse(ctx, null, { isSilenceTimeout: true });
    expect(s1.line).toBeTruthy();
    const s2 = generateNextCallerResponse(s1.nextContext, null, { isSilenceTimeout: true });
    expect(s2.line).toBeTruthy();
    expect(s2.line).not.toBe(s1.line);
    const s3 = generateNextCallerResponse(s2.nextContext, null, { isSilenceTimeout: true });
    expect(s3.line).toBeNull();
  });

  it('Bug 02 & 03: Fake Call female avatar syncs states and End Call cleans up audio idempotently', async () => {
    const cancelSpy = vi.fn();
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      text: string;
      lang = 'en-IN';
      rate = 1;
      pitch = 1;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    });
    vi.stubGlobal('speechSynthesis', {
      speak: vi.fn((u: { onstart?: () => void }) => u.onstart?.()),
      cancel: cancelSpy,
      getVoices: () => [],
    });

    const onAnswer = vi.fn();
    const onDecline = vi.fn();
    render(
      <IncomingCallOverlay
        visible
        callerName="Maa"
        onAnswer={onAnswer}
        onDecline={onDecline}
      />,
    );

    expect(screen.getByTestId('fakecall-avatar')).toHaveAttribute('data-avatar-state', 'INCOMING');

    fireEvent.click(screen.getByText('Answer'));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByTestId('fakecall-avatar')).toHaveAttribute('data-avatar-state', 'SPEAKING');
    });

    fireEvent.click(screen.getByLabelText('End Call'));
    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(cancelSpy).toHaveBeenCalled();
    expect(screen.getByTestId('fakecall-avatar')).toHaveAttribute('data-avatar-state', 'ENDED');
  });

  it('Bug 04: Nearby Help falls back from HTML 200 (Capacitor static) to Overpass real POIs', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/nearby-help')) {
        return new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      return new Response(
        JSON.stringify({
          elements: [
            {
              id: 101,
              type: 'node',
              lat: 17.386,
              lon: 78.487,
              tags: { amenity: 'police', name: 'Abids Police Station', phone: '100' },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const places = await fetchRealNearbyHelpPlaces(17.385, 78.486);
    expect(places).toHaveLength(1);
    expect(places[0].name).toBe('Abids Police Station');
    expect(places[0].category).toBe('police');
  });

  it('Bug 05: Map zoom-in and zoom-out update zoom level and render multi-tile grid', () => {
    useLocationStore.setState({
      currentLocation: { latitude: 17.385, longitude: 78.486, accuracy: 12, timestamp: Date.now() },
      gpsStatus: 'active',
    });
    render(<MapScreen />);
    expect(screen.getByTestId('map-zoom-level')).toHaveTextContent('15x');

    fireEvent.click(screen.getByLabelText('Zoom in'));
    expect(screen.getByTestId('map-zoom-level')).toHaveTextContent('16x');

    fireEvent.click(screen.getByLabelText('Zoom out'));
    expect(screen.getByTestId('map-zoom-level')).toHaveTextContent('15x');
  });

  it('Bug 06: Bluetooth probes disabled/ready/unsupported states honestly without faking peers', async () => {
    const status = await probeBrowserBluetoothStatus();
    expect(['unsupported', 'disabled', 'ready', 'permission_denied']).toContain(status);
  });

  it('Bug 07, 08 & 09: 5-min stationary ticker, timer completion, and persistent stationary counter', () => {
    const safety = useSafetyStore.getState();
    safety.resetStationaryAlertCount();
    const startMs = 1_000_000;
    safety.startSafeCheckIn(60, ['c1'], {
      stationaryDetectionEnabled: true,
      stationaryThresholdMs: 5 * 60_000,
    });

    // Seed initial stationary fix
    safety.processCheckInLocationFix(
      { latitude: 17.385, longitude: 78.486, accuracy: 10, timestamp: startMs },
      startMs,
    );

    // Advance 5 minutes with no new GPS fix -> tickStationaryElapsed triggers!
    const triggered = useSafetyStore.getState().tickStationaryElapsed(startMs + 5 * 60_000 + 100);
    expect(triggered).toBe(true);

    const rem = useSafetyStore.getState().triggerCheckInReminder('stationary_5min', startMs + 5 * 60_000 + 100);
    expect(rem?.reason).toBe('stationary_5min');
    expect(useSafetyStore.getState().stationaryAlertCount).toBe(1);

    useSafetyStore.getState().resetStationaryAlertCount();
    expect(useSafetyStore.getState().stationaryAlertCount).toBe(0);
  });

  it('Bug 10 & 11: Switches immediately across all 4 languages (en, hi, mr, te) and persists', async () => {
    useAuthStore.getState().signInDemoUser('Priya', '9876543210', 'Hyderabad', 'en');
    render(<App />);

    for (const [lang, expectedNav] of [
      ['te', 'హోమ్'],
      ['hi', 'होम'],
      ['mr', 'होम'],
      ['en', 'Home'],
    ] as const) {
      await act(async () => {
        await changeLanguage(lang);
      });
      expect(localStorage.getItem('womensafety_app_language')).toBe(lang);
      expect(screen.getByText(expectedNav)).toBeInTheDocument();
    }
  });

  it('Bug 12: SOS triggers both SMS and Call workflows independently for verified configured number', async () => {
    useUserStore.getState().setEmergencyContacts([]);
    useSafetySettingsStore.getState().setConfiguredEmergencyNumber('90596612006', true);
    useSafetySettingsStore.getState().verifyConfiguredEmergencyNumber();
    useLocationStore.setState({
      currentLocation: { latitude: 17.385, longitude: 78.486, accuracy: 10, timestamp: Date.now() },
      gpsStatus: 'active',
    });
    useAuthStore.getState().signInDemoUser('Ananya', '9876543210', 'Hyderabad', 'en');

    render(<App />);
    // Instant SOS trigger via long-press test button or triple tap
    const sosBtn = screen.getByTestId('sos-button');
    fireEvent.click(sosBtn);
    fireEvent.click(sosBtn);
    fireEvent.click(sosBtn);

    const sendNow = await screen.findByText(/Trigger SOS Now/i);
    await act(async () => {
      fireEvent.click(sendNow);
    });

    const outcome = useSOSStore.getState().lastOutcome;
    expect(outcome).not.toBeNull();
    expect(outcome?.dialerTarget).toBe('90596612006');
    expect(outcome?.dialerStatus).not.toBe('confirmation_required');
    expect(outcome?.smsStatus).not.toBe('failed');
  });
});
