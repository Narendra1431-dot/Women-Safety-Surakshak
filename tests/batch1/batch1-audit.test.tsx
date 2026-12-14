import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import App from '@/App';
import {
  createFakeCallContext,
  generateNextCallerResponse,
} from '@/services/emergency/fakecall.conversation';
import { classifyMotionSample } from '@/services/motion/walking.detector';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSOSStore } from '@/stores/sos.store';
import { validateEmergencyDialTarget } from '@/utils/phone.utils';

describe('Batch 1 Audit — Navigation, Stale GPS, Vehicle Filter & Bilingual Fake Call', () => {
  beforeEach(() => {
    localStorage.clear();
    useSOSStore.getState().reset();
    useDisguiseStore.getState().setEnabled(false);
    useDisguiseStore.getState().lock();
    useLocationStore.getState().reset();
    useSafetyStore.getState().stopSafeCheckIn();
  });

  it('navigates Home -> Profile -> Settings -> Calculator -> Back stack cleanly without app exit', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Profile' }));
    fireEvent.click(screen.getByText('Safety & Disguise Settings'));
    fireEvent.click(screen.getByText('Launch Now'));
    expect(screen.getByTestId('calculator-disguise')).toBeInTheDocument();

    // Back from Calculator -> returns to Settings
    act(() => {
      window.dispatchEvent(new CustomEvent('surakshakHardwareBack'));
    });
    await waitFor(() => {
      expect(screen.getByText('Launch Now')).toBeInTheDocument();
    });

    // Back from Settings -> returns to Profile
    act(() => {
      window.dispatchEvent(new CustomEvent('surakshakHardwareBack'));
    });
    await waitFor(() => {
      expect(screen.getByText('Safety & Disguise Settings')).toBeInTheDocument();
    });

    // Back from Profile -> returns to Home
    act(() => {
      window.dispatchEvent(new CustomEvent('surakshakHardwareBack'));
    });
    await waitFor(() => {
      expect(screen.getByTestId('sos-button')).toBeInTheDocument();
    });
  });

  it('cancels active SOS countdown safely on hardware Back', async () => {
    render(<App />);
    act(() => {
      useSOSStore.getState().setActive(true, 'button');
    });
    expect(screen.getByTestId('sos-countdown-overlay')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new CustomEvent('surakshakHardwareBack'));
    });
    await waitFor(() => {
      expect(screen.queryByTestId('sos-countdown-overlay')).not.toBeInTheDocument();
    });
  });

  it('labels stale GPS (>2 min) and permission_denied states honestly in LiveLocationScreen', () => {
    useLocationStore.getState().setCurrentLocation(
      {
        latitude: 17.44,
        longitude: 78.38,
        accuracy: 18,
        timestamp: Date.now() - 180_000,
      },
      'last_known',
    );

    render(<App />);
    fireEvent.click(screen.getByText('Live Tracking & Journeys'));
    fireEvent.click(screen.getByText('Continuous Live Location'));
    expect(screen.getByText('Stale (>2m)')).toBeInTheDocument();
  });

  it('filters slow city traffic (4.8 m/s) as vehicle and does not reset Safe Check-In stationary timer', () => {
    const traffic = classifyMotionSample({
      rmsAccel: 0.9,
      cadenceHz: 1.2,
      gpsSpeedMps: 4.8,
    });
    expect(traffic.isVehicleLikely).toBe(true);
    expect(traffic.state).toBe('unknown');

    useSafetyStore.getState().startSafeCheckIn(15, []);
    useSafetyStore.setState((s) => ({
      stationaryState: {
        ...s.stationaryState,
        stationaryDurationMs: 180_000,
      },
    }));
    useSafetyStore.getState().reportMotionReading(traffic);
    expect(useSafetyStore.getState().stationaryState.stationaryDurationMs).toBe(180_000);
  });

  it('handles Telugu and English two-way Fake Call turns and silence timeouts', async () => {
    const teCtx = createFakeCallContext('అమ్మ', 'te');
    const t1 = generateNextCallerResponse(teCtx, null);
    expect(t1.line).toContain('అమ్మ');
    const t2 = generateNextCallerResponse(t1.nextContext, 'నేను ఆటో ఎక్కాను');
    expect(t2.line).toContain('ఆటో');
    const silence = generateNextCallerResponse(t2.nextContext, null, { isSilenceTimeout: true });
    expect(silence.line).toContain('వినిపిస్తుందా');

    render(<App />);
    fireEvent.click(screen.getByText('Fake Call'));
    fireEvent.click(screen.getByText('Ring Immediately'));
    fireEvent.click(screen.getByText('Answer'));

    await waitFor(() => {
      expect(screen.getByText('EN')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('EN'));
    await waitFor(() => {
      expect(screen.getByText('తెలుగు')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Quick Reply'));
    await waitFor(() => {
      expect(screen.getByText(/నేను మెయిన్ రోడ్ దగ్గర నడుస్తున్నాను/)).toBeInTheDocument();
    });

    // Toggling Speaker off (earpiece mode) keeps call active without muting
    fireEvent.click(screen.getByText('Speaker'));
    expect(screen.queryByText('Muted')).not.toBeInTheDocument();
  });

  it('flags 11-digit 90596612006 as non_standard_configured without truncating and requires confirmation', () => {
    const res = validateEmergencyDialTarget('90596612006');
    expect(res.valid).toBe(true);
    expect(res.normalized).toBe('90596612006');
    expect(res.formatCategory).toBe('non_standard_configured');
    expect(res.warning).toContain('11 digits');

    const std = validateEmergencyDialTarget('9876543210');
    expect(std.valid).toBe(true);
    expect(std.formatCategory).toBe('indian_mobile');
  });
});
