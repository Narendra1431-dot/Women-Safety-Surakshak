import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import App from '@/App';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useSOSStore } from '@/stores/sos.store';

describe('Women Safety App integration', () => {
  beforeEach(() => {
    useSOSStore.getState().reset();
    useDisguiseStore.getState().setEnabled(false);
    useDisguiseStore.getState().lock();
  });

  it('renders Home dashboard and triggers SOS countdown on triple-tap', () => {
    render(<App />);
    const sosBtn = screen.getByTestId('sos-button');

    fireEvent.click(sosBtn);
    expect(screen.getByText('Tap 2 more times!')).toBeInTheDocument();

    fireEvent.click(sosBtn);
    expect(screen.getByText('Tap 1 more time!')).toBeInTheDocument();

    fireEvent.click(sosBtn);
    expect(screen.getByTestId('sos-countdown-overlay')).toBeInTheDocument();

    // Cancel returns cleanly
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.queryByTestId('sos-countdown-overlay')).not.toBeInTheDocument();
  });

  it('opens Fake Call scheduler and triggers Incoming Call overlay immediately', () => {
    render(<App />);
    fireEvent.click(screen.getByText('Fake Call'));
    fireEvent.click(screen.getByText('Ring Immediately'));
    expect(screen.getByTestId('incoming-call-overlay')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Decline'));
    expect(screen.queryByTestId('incoming-call-overlay')).not.toBeInTheDocument();
  });

  it('launches Calculator Disguise Mode and unlocks with default PIN 1234 + =', async () => {
    render(<App />);
    fireEvent.click(screen.getByText('Calculator'));
    expect(screen.getByTestId('calculator-disguise')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    expect(screen.getByTestId('calculator-display')).toHaveTextContent('1234');

    fireEvent.click(screen.getByRole('button', { name: '=' }));
    await waitFor(() => {
      expect(screen.getByTestId('sos-button')).toBeInTheDocument();
    });
  });

  it('navigates across Map, Community, Info, and Profile tabs', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    expect(screen.getByText(/Unsafe Zones/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Community' }));
    expect(screen.getByText('All India')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Info' }));
    expect(screen.getByText('Laws for Women')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Profile' }));
    expect(screen.getByText('Safety & Disguise Settings')).toBeInTheDocument();
  });
});
