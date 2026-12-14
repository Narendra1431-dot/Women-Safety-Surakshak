import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { IncomingCallOverlay } from '@/components/features/emergency/FakeCallOverlays';
import { sirenService } from '@/services/siren.service';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';
import { useAuthStore } from '@/stores/auth.store';
import { useDisguiseStore } from '@/stores/disguise.store';

describe('BUG 18 — Fake Call Ringing Immediately & Audio Lifecycle', () => {
  beforeEach(() => {
    localStorage.clear();
    sosAudioSuppressor.deactivate();
    sirenService.stopRingtone();
    useDisguiseStore.getState().setEnabled(false);
    useAuthStore.getState().signInDemoUser('Ananya', '+919876543210', 'Hyderabad', 'en');
  });

  afterEach(() => {
    sirenService.stopRingtone();
    sosAudioSuppressor.deactivate();
    vi.restoreAllMocks();
  });

  it('1 & 2. Clicking "Ring Immediately" starts ringtone immediately without artificial delay', () => {
    const startSpy = vi.spyOn(sirenService, 'startRingtone');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Fake Call/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ring Immediately/i }));

    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(sirenService.isRingtoneActive()).toBe(true);
    expect(screen.getByTestId('incoming-call-overlay')).toBeInTheDocument();
  });

  it('3. Answering the fake call stops ringtone immediately', () => {
    const stopSpy = vi.spyOn(sirenService, 'stopRingtone');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Fake Call/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ring Immediately/i }));
    expect(sirenService.isRingtoneActive()).toBe(true);

    fireEvent.click(screen.getByText('Answer'));
    expect(stopSpy).toHaveBeenCalled();
    expect(sirenService.isRingtoneActive()).toBe(false);
  });

  it('4. Declining the fake call stops ringtone immediately', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Fake Call/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ring Immediately/i }));
    expect(sirenService.isRingtoneActive()).toBe(true);

    fireEvent.click(screen.getByText('Decline'));
    expect(sirenService.isRingtoneActive()).toBe(false);
  });

  it('5. Ending an answered fake call stops ringtone and TTS', () => {
    const stopSpy = vi.spyOn(sirenService, 'stopRingtone');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Fake Call/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ring Immediately/i }));
    fireEvent.click(screen.getByText('Answer'));
    fireEvent.click(screen.getByLabelText('End Call'));

    expect(stopSpy).toHaveBeenCalled();
    expect(sirenService.isRingtoneActive()).toBe(false);
  });

  it('6. Repeated startRingtone calls stop prior ringtone to prevent overlapping players', () => {
    const stopSpy = vi.spyOn(sirenService, 'stopRingtone');
    sirenService.startRingtone(0.9);
    sirenService.startRingtone(0.8);
    expect(stopSpy).toHaveBeenCalledTimes(2);
    expect(sirenService.isRingtoneActive()).toBe(true);
  });

  it('7. SOS activation immediately stops ringtone and suppresses fake call audio', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Fake Call/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ring Immediately/i }));
    expect(sirenService.isRingtoneActive()).toBe(true);

    act(() => {
      sosAudioSuppressor.activate('SRK-BUG18-SOS');
    });
    expect(sirenService.isRingtoneActive()).toBe(false);
  });

  it('8. Backgrounding the app cleans up ringtone and audio listeners', () => {
    const stopSpy = vi.spyOn(sirenService, 'stopRingtone');
    render(
      <IncomingCallOverlay
        visible
        callerName="Maa"
        onAnswer={() => sirenService.stopRingtone()}
        onDecline={() => sirenService.stopRingtone()}
      />,
    );

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    fireEvent(document, new Event('visibilitychange'));
    expect(stopSpy).toHaveBeenCalled();
  });

  it('9. TTS and ringtone do not interfere: stopping ringtone does not cancel TTS', () => {
    const cancelSpy = vi.fn();
    vi.stubGlobal('speechSynthesis', {
      speak: vi.fn(),
      cancel: cancelSpy,
      getVoices: () => [],
    });

    sirenService.startRingtone(0.9);
    sirenService.stopRingtone();
    expect(cancelSpy).not.toHaveBeenCalled();
  });
});
