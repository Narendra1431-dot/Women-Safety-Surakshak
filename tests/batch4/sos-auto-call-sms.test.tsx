import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';
import { useSOSStore } from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';

describe('Automatic SOS SMS & Primary Contact Call Workflow', () => {
  beforeEach(() => {
    localStorage.clear();
    useSOSStore.getState().reset();
    useSOSStore.setState({ dispatchedIncidentIds: [] });
    useSafetySettingsStore.getState().resetToDefaults();
    useUserStore.getState().reset();
    useAuthStore.getState().signInDemoUser('Ananya', '9876543210', 'Hyderabad', 'en');
    useLocationStore.setState({
      currentLocation: { latitude: 17.385, longitude: 78.486, accuracy: 10, timestamp: Date.now() },
      gpsStatus: 'active',
    });
    vi.restoreAllMocks();
  });

  it('dispatches SOS SMS to smsEnabled contacts and calls Primary Contact independently without duplicates', async () => {
    useUserStore.getState().addEmergencyContact({
      name: 'Mother',
      phone: '+919849011111',
      relationship: 'Mother',
      isPrimary: true,
      smsEnabled: true,
      callEnabled: true,
    });
    useUserStore.getState().addEmergencyContact({
      name: 'Sister',
      phone: '+919849022222',
      relationship: 'Sister',
      isPrimary: false,
      smsEnabled: true,
      callEnabled: false,
    });

    render(<App />);
    const sosBtn = screen.getByTestId('sos-button');
    fireEvent.click(sosBtn);
    fireEvent.click(sosBtn);
    fireEvent.click(sosBtn);

    const triggerNow = await screen.findByText(/Trigger SOS Now/i);
    await act(async () => {
      fireEvent.click(triggerNow);
    });

    const outcome = useSOSStore.getState().lastOutcome;
    expect(outcome).not.toBeNull();
    expect(outcome?.primaryContactName).toBe('Mother');
    expect(outcome?.primaryContactPhone).toBe('+919849011111');
    expect(outcome?.sent).toBe(2);
    expect(outcome?.smsState).toBe('USER_ACTION_REQUIRED');
    expect(outcome?.callState).toBeTruthy();
    expect(outcome?.message).toContain('Incident ID:');
    expect(outcome?.recipientResults).toHaveLength(2);

    // Duplicate dispatch with same incidentId is blocked
    const dupAllowed = useSOSStore.getState().markIncidentDispatched(outcome!.incidentId!);
    expect(dupAllowed).toBe(false);
  });

  it('updates per-recipient SMS delivery status independently when native SENT/DELIVERY_CONFIRMED arrives', () => {
    useSOSStore.getState().setLastOutcome({
      sent: 2,
      failed: 0,
      incidentId: 'SRK-SOS-999',
      smsState: 'SENDING',
      callState: 'CALL_INITIATED',
      recipientResults: [
        { phone: '+919849011111', name: 'Mother', status: 'SENDING' },
        { phone: '+919849022222', name: 'Sister', status: 'SENDING' },
      ],
    });

    useSOSStore.getState().updateSmsRecipientStatus('SRK-SOS-999', '+919849011111', 'SENT');
    expect(useSOSStore.getState().lastOutcome?.smsState).toBe('SENDING');

    useSOSStore.getState().updateSmsRecipientStatus('SRK-SOS-999', '+919849022222', 'SENT');
    expect(useSOSStore.getState().lastOutcome?.smsState).toBe('SENT');

    useSOSStore.getState().updateSmsRecipientStatus('SRK-SOS-999', '+919849011111', 'DELIVERY_CONFIRMED');
    expect(useSOSStore.getState().lastOutcome?.smsState).toBe('DELIVERY_CONFIRMED');
  });
});
