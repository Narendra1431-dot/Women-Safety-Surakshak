import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useAuthStore } from '@/stores/auth.store';
import { useDisguiseStore } from '@/stores/disguise.store';

describe('Batch 3 — End-to-End UI & Navigation Integration', () => {
  beforeEach(() => {
    localStorage.clear();
    useDisguiseStore.getState().setEnabled(false);
    useAuthStore.getState().signInDemoUser('Ananya', '+919876543210', 'Hyderabad', 'en');
  });

  it('navigates through Safety Settings, Diagnostics, Cloud Sync, and Telugu language switch', () => {
    render(<App />);

    // Open Profile tab
    fireEvent.click(screen.getByRole('button', { name: /profile/i }));
    expect(screen.getByText(/తెలుగు/i)).toBeInTheDocument();

    // Switch language to Telugu
    fireEvent.click(screen.getByRole('button', { name: /తెలుగు/i }));

    // Open Safety Settings (now translated to Telugu!)
    fireEvent.click(screen.getByRole('button', { name: /Safety & Disguise Settings/i }));
    expect(screen.getByText('భద్రతా సెట్టింగ్‌లు')).toBeInTheDocument();
    expect(screen.getByText(/Voice Notifications \(TTS\)/i)).toBeInTheDocument();

    // Open Diagnostics from Safety Settings
    fireEvent.click(screen.getByRole('button', { name: /డయాగ్నోస్టిక్స్/i }));
    expect(screen.getByText('సిస్టమ్ డయాగ్నోస్టిక్స్')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run Diagnostics/i })).toBeInTheDocument();

    // Go back to Safety Settings, then open Cloud Sync
    const backButtons = screen.getAllByRole('button').filter((b) => b.querySelector('svg.lucide-arrow-left'));
    fireEvent.click(backButtons[0]);
    fireEvent.click(screen.getByRole('button', { name: /క్లౌడ్ సింక్/i }));
    expect(screen.getByText(/Cloud Sync & Privacy/i)).toBeInTheDocument();
    expect(screen.getByText(/క్లౌడ్ గోప్యతా నియంత్రణలు/i)).toBeInTheDocument();
  });
});
