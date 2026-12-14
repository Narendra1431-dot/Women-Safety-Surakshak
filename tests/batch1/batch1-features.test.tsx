import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import App from '@/App';
import { APP_CONFIG } from '@/constants/config';
import {
  createFakeCallContext,
  generateNextCallerResponse,
} from '@/services/emergency/fakecall.conversation';
import { classifyMotionSample } from '@/services/motion/walking.detector';
import {
  cancelSOSMachine,
  canExecuteDialerHandoff,
  createSOSMachineState,
  enterSOSCooldown,
  recordDialerHandoff,
  registerSOSTrigger,
} from '@/services/sos/sos.machine';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSOSStore } from '@/stores/sos.store';
import { validateEmergencyDialTarget } from '@/utils/phone.utils';

describe('Batch 1 — First 5 Critical Features', () => {
  beforeEach(() => {
    localStorage.clear();
    useSOSStore.getState().reset();
    useDisguiseStore.getState().setEnabled(false);
    useDisguiseStore.getState().lock();
    useLocationStore.getState().reset();
    useSafetyStore.getState().stopSafeCheckIn();
  });

  it('Feature 1: opens Calculator, preserves state, and returns to previous screen on Back', async () => {
    render(<App />);

    // Open calculator from Home
    fireEvent.click(screen.getByText('Calculator'));
    expect(screen.getByTestId('calculator-disguise')).toBeInTheDocument();

    // Perform calculation 2 + 3 = 5
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '+' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: '=' }));
    await waitFor(() => {
      expect(screen.getByTestId('calculator-display')).toHaveTextContent('5');
    });

    // Android hardware back closes calculator and returns to Home
    act(() => {
      window.dispatchEvent(new CustomEvent('surakshakHardwareBack'));
    });
    await waitFor(() => {
      expect(screen.getByTestId('sos-button')).toBeInTheDocument();
    });

    // Reopen calculator -> state (5) is preserved, Toolbar Back also returns cleanly
    fireEvent.click(screen.getByText('Calculator'));
    expect(screen.getByTestId('calculator-display')).toHaveTextContent('5');
    fireEvent.click(screen.getByTestId('calculator-back-btn'));
    expect(screen.getByTestId('sos-button')).toBeInTheDocument();
  });

  it('Feature 2: requires consent and formats live GPS + Google Maps URL cleanly', async () => {
    const now = Date.now();
    useLocationStore.getState().setCurrentLocation(
      {
        latitude: 17.385044,
        longitude: 78.486671,
        accuracy: 14,
        timestamp: now,
      },
      'live_gps',
    );

    render(<App />);
    // Navigate to Live Location via Tracking modal
    fireEvent.click(screen.getByText('Live Tracking & Journeys'));
    fireEvent.click(screen.getByText('Continuous Live Location'));

    expect(screen.getByText(/Latitude: 17\.385044/)).toBeInTheDocument();
    expect(screen.getByText(/Longitude: 78\.486671/)).toBeInTheDocument();
    expect(screen.getByText(/Accuracy: 14 meters/)).toBeInTheDocument();
    expect(
      screen.getByText(/https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=17\.385044,78\.486671/),
    ).toBeInTheDocument();

    // Attempt start without consent -> shows error
    fireEvent.click(screen.getByText('Start Live Location Share'));
    expect(screen.getByText(/Please confirm consent/i)).toBeInTheDocument();

    // Grant consent and start sharing, then stop sharing
    const consentBox = screen.getByRole('checkbox');
    fireEvent.click(consentBox);
    fireEvent.click(screen.getByText('Start Live Location Share'));
    await waitFor(() => {
      expect(screen.getByText('Live Sharing Active')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Stop Sharing Location'));
    expect(screen.queryByText('Live Sharing Active')).not.toBeInTheDocument();
  });

  it('Feature 3: enforces SOS triple-trigger state machine, configured number validation, and single dialer handoff', () => {
    expect(validateEmergencyDialTarget(APP_CONFIG.CONFIGURED_SOS_CALL_NUMBER).valid).toBe(true);
    expect(validateEmergencyDialTarget('0000000000').valid).toBe(false);
    expect(validateEmergencyDialTarget('abc').valid).toBe(false);

    let m = createSOSMachineState();
    const t0 = 1_700_000_000_000;

    // 1st trigger
    const r1 = registerSOSTrigger(m, t0);
    expect(r1.accepted).toBe(true);
    expect(r1.reason).toBe('counted');
    expect(r1.next.triggerCount).toBe(1);
    m = r1.next;

    // Accidental rapid bounce (<120ms) is ignored
    const bounce = registerSOSTrigger(m, t0 + 40);
    expect(bounce.accepted).toBe(false);
    expect(bounce.reason).toBe('duplicate_bounce');

    // 2nd trigger
    const r2 = registerSOSTrigger(m, t0 + 300);
    expect(r2.accepted).toBe(true);
    expect(r2.next.triggerCount).toBe(2);
    m = r2.next;

    // 3rd trigger -> activates countdown with incidentId
    const r3 = registerSOSTrigger(m, t0 + 600);
    expect(r3.accepted).toBe(true);
    expect(r3.reason).toBe('activated');
    expect(r3.next.incidentId).toMatch(/^SRK-SOS-/);
    m = r3.next;

    // Only one dialer handoff allowed per incidentId
    expect(canExecuteDialerHandoff(m)).toBe(true);
    m = recordDialerHandoff(m, {
      opened: true,
      status: 'dialer_opened',
      target: APP_CONFIG.CONFIGURED_SOS_CALL_NUMBER,
    });
    expect(canExecuteDialerHandoff(m)).toBe(false);

    // Cooldown blocks immediate re-trigger; cancel resets cleanly
    m = enterSOSCooldown(m, t0 + 1000);
    expect(registerSOSTrigger(m, t0 + 2000).reason).toBe('cooldown_active');
    m = cancelSOSMachine(m);
    expect(m.phase).toBe('idle');
    expect(m.triggerCount).toBe(0);
  });

  it('Feature 4: classifies walking/running/stationary, filters vehicles, and integrates with Safe Check-In', () => {
    expect(classifyMotionSample({ rmsAccel: 0.15, cadenceHz: 0.1 }).state).toBe('stationary');
    expect(classifyMotionSample({ rmsAccel: 1.4, cadenceHz: 1.8 }).state).toBe('walking');
    expect(classifyMotionSample({ rmsAccel: 3.6, cadenceHz: 3.0 }).state).toBe('running');

    // Vehicle movement (high GPS speed without running cadence) is filtered
    const vehicle = classifyMotionSample({
      rmsAccel: 1.1,
      cadenceHz: 1.0,
      gpsSpeedMps: 12.0,
    });
    expect(vehicle.isVehicleLikely).toBe(true);
    expect(vehicle.state).toBe('unknown');

    // Safe Check-In integration: walking resets stationary duration
    useSafetyStore.getState().startSafeCheckIn(15, []);
    useSafetyStore.setState((s) => ({
      stationaryState: {
        ...s.stationaryState,
        stationaryDurationMs: 240_000,
      },
    }));
    useSafetyStore.getState().reportMotionReading({
      state: 'walking',
      confidence: 0.85,
      cadenceHz: 1.8,
      rmsAccel: 1.5,
      sensorAvailable: true,
      isVehicleLikely: false,
      timestamp: Date.now(),
    });
    expect(useSafetyStore.getState().stationaryState.stationaryDurationMs).toBe(0);
  });

  it('Feature 5: supports bilingual Interactive Fake Call conversation, controls, and clean teardown', async () => {
    const enCtx = createFakeCallContext('Maa', 'en');
    const g = generateNextCallerResponse(enCtx, null);
    expect(g.line).toContain('Maa');
    const cab = generateNextCallerResponse(g.nextContext, 'I am in an auto near the gate');
    expect((cab.line ?? '').toLowerCase()).toContain('auto');

    const teCtx = createFakeCallContext('అమ్మ', 'te');
    const teGreeting = generateNextCallerResponse(teCtx, null);
    expect(teGreeting.line).toContain('అమ్మ');

    // UI flow
    render(<App />);
    fireEvent.click(screen.getByText('Fake Call'));
    fireEvent.click(screen.getByText('Ring Immediately'));
    expect(screen.getByTestId('incoming-call-overlay')).toBeInTheDocument();
    expect(screen.getByText(/Simulated Safety Call/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Answer'));
    await waitFor(() => {
      expect(screen.getByText('Quick Reply')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Quick Reply'));
    fireEvent.click(screen.getByText('Mute'));
    expect(screen.getByText('Muted')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'End Call' }));
    expect(screen.queryByTestId('incoming-call-overlay')).not.toBeInTheDocument();
  });
});
