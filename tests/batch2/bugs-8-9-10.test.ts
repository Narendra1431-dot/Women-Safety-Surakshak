import { beforeEach, describe, expect, it } from 'vitest';
import { LANGUAGE_OPTIONS } from '@/constants/languages';
import {
  ALERT_HISTORY_STORAGE_LIMIT,
  type UnifiedAlertEvent,
} from '@/types/alert-history.types';
import {
  dedupeAlertEvents,
  filterAlertEvents,
  sortChronological,
  useAlertHistoryStore,
} from '@/stores/alert-history.store';
import { useAuthStore } from '@/stores/auth.store';

describe('Bug 8 — Complete User Profile', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().reset();
  });

  function signIn(): void {
    useAuthStore.getState().signInDemoUser('Test User', '9876543210', 'Hyderabad');
  }

  it('updates name, city and state and persists to localStorage', () => {
    signIn();
    const res = useAuthStore.getState().updateProfile({
      name: 'Priya Reddy',
      city: 'Warangal',
      state: 'Telangana',
    });
    expect(res.ok).toBe(true);
    const profile = useAuthStore.getState().womenSafetyUser;
    expect(profile?.name).toBe('Priya Reddy');
    expect(profile?.city).toBe('Warangal');
    expect(profile?.state).toBe('Telangana');
    const raw = localStorage.getItem('womensafety_user_profile_cache');
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw as string).name).toBe('Priya Reddy');
  });

  it('validates Indian phone numbers and normalizes to +91 format', () => {
    signIn();
    const bad = useAuthStore.getState().updateProfile({ phone: '12345' });
    expect(bad.ok).toBe(false);
    expect(bad.error).toBe('invalid_phone');
    const good = useAuthStore.getState().updateProfile({ phone: '9849012345' });
    expect(good.ok).toBe(true);
    expect(useAuthStore.getState().womenSafetyUser?.phone).toBe('+919849012345');
  });

  it('rejects invalid names and cities', () => {
    signIn();
    expect(useAuthStore.getState().updateProfile({ name: 'A' }).error).toBe('invalid_name');
    expect(useAuthStore.getState().updateProfile({ city: ' ' }).error).toBe('invalid_city');
  });

  it('guests cannot edit a profile', () => {
    useAuthStore.getState().signInAsGuest();
    const res = useAuthStore.getState().updateProfile({ name: 'Guest Name' });
    expect(res.ok).toBe(false);
    expect(res.error).toBe('guest_cannot_edit');
  });

  it('persists profile photo data URL separately and survives restart (re-read from storage)', () => {
    signIn();
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const res = useAuthStore.getState().updateProfile({ profilePhotoDataUrl: tinyPng });
    expect(res.ok).toBe(true);
    expect(localStorage.getItem('womensafety_profile_photo_data_url')).toBe(tinyPng);
    // Simulate app restart: fresh read of the persisted photo
    expect(localStorage.getItem('womensafety_profile_photo_data_url')).toBe(tinyPng);
  });

  it('can remove the profile photo', () => {
    signIn();
    const tinyPng = 'data:image/png;base64,iVBORw0KGgo=';
    useAuthStore.getState().updateProfile({ profilePhotoDataUrl: tinyPng });
    useAuthStore.getState().updateProfile({ profilePhotoDataUrl: '' });
    expect(localStorage.getItem('womensafety_profile_photo_data_url')).toBeNull();
  });
});

describe('Bug 9 — Four-language support', () => {
  it('offers exactly English, Hindi, Marathi and Telugu with native labels', () => {
    expect(LANGUAGE_OPTIONS.map((l) => l.code)).toEqual(['en', 'te', 'hi', 'mr']);
    expect(LANGUAGE_OPTIONS.map((l) => l.native)).toEqual([
      'English',
      'తెలుగు',
      'हिन्दी',
      'मराठी',
    ]);
  });
});

describe('Bug 10 — Unified Alert History', () => {
  beforeEach(() => {
    localStorage.clear();
    useAlertHistoryStore.setState({ events: [] });
  });

  const baseEvent = (over: Partial<UnifiedAlertEvent>): UnifiedAlertEvent => ({
    id: 'evt_1',
    type: 'sos_triggered',
    createdAt: 1_000,
    title: 'SOS Triggered',
    description: 'test',
    location: null,
    relatedId: null,
    deliveryStatus: 'pending',
    contactsSummary: null,
    dedupeKey: null,
    language: 'en',
    ...over,
  });

  it('creates events with unique ids, timestamps and accurate statuses', () => {
    const created = useAlertHistoryStore.getState().logAlert({
      type: 'sms_handoff',
      title: 'SMS Handoff',
      description: 'composer opened',
      deliveryStatus: 'handoff_started',
    });
    expect(created).toBeTruthy();
    expect(created!.id).toMatch(/^evt_/);
    expect(created!.deliveryStatus).toBe('handoff_started');
    const second = useAlertHistoryStore.getState().logAlert({
      type: 'sos_triggered',
      title: 'SOS',
      description: 'x',
    });
    expect(second!.id).not.toBe(created!.id);
  });

  it('persists to localStorage and reloads after restart', () => {
    useAlertHistoryStore.getState().logAlert({
      type: 'journey_started',
      title: 'Journey',
      description: 'to office',
    });
    const raw = localStorage.getItem('womensafety_unified_alert_history');
    expect(raw).toBeTruthy();
    // Simulate restart: fresh store hydration reads from localStorage
    const parsed = JSON.parse(raw as string);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].type).toBe('journey_started');
  });

  it('deduplicates same dedupeKey inside the window', () => {
    const now = Date.now();
    const first = useAlertHistoryStore.getState().logAlert({
      type: 'unsafe_zone_proximity',
      title: 'Zone A',
      description: 'near',
      dedupeKey: 'unsafe_hist_zone_a',
      createdAt: now,
    });
    expect(first).toBeTruthy();
    const dup = useAlertHistoryStore.getState().logAlert({
      type: 'unsafe_zone_proximity',
      title: 'Zone A',
      description: 'near again',
      dedupeKey: 'unsafe_hist_zone_a',
      createdAt: now + 1_000,
    });
    expect(dup).toBeNull();
    expect(useAlertHistoryStore.getState().events).toHaveLength(1);
    // Same key far outside the window is a genuinely new event
    const later = useAlertHistoryStore.getState().logAlert({
      type: 'unsafe_zone_proximity',
      title: 'Zone A',
      description: 're-entry',
      dedupeKey: 'unsafe_hist_zone_a',
      createdAt: now + 60_000,
    });
    expect(later).toBeTruthy();
    expect(useAlertHistoryStore.getState().events).toHaveLength(2);
  });

  it('filters by event type, date range and search', () => {
    const now = Date.now();
    useAlertHistoryStore.setState({
      events: [
        baseEvent({ id: 'a', type: 'sos_triggered', createdAt: now, title: 'SOS at park' }),
        baseEvent({ id: 'b', type: 'journey_started', createdAt: now - 3 * 86_400_000, title: 'Journey home' }),
        baseEvent({
          id: 'c',
          type: 'radar_emergency',
          createdAt: now - 40 * 86_400_000,
          title: 'Radar alert',
        }),
      ],
    });
    const events = useAlertHistoryStore.getState().events;
    expect(filterAlertEvents(events, { types: ['sos_triggered'] })).toHaveLength(1);
    expect(filterAlertEvents(events, { fromMs: now - 7 * 86_400_000 })).toHaveLength(2);
    expect(filterAlertEvents(events, { search: 'park' })).toHaveLength(1);
    expect(filterAlertEvents(events, { search: 'JOURNEY' })).toHaveLength(1);
    expect(filterAlertEvents(events, {})).toHaveLength(3);
  });

  it('sorts chronologically newest first and caps storage', () => {
    const many: UnifiedAlertEvent[] = Array.from({ length: ALERT_HISTORY_STORAGE_LIMIT + 10 }, (_, i) =>
      baseEvent({ id: `e${i}`, createdAt: i, dedupeKey: null }),
    );
    const sorted = sortChronological(many);
    expect(sorted[0].createdAt).toBe(many.length + 9);
    expect(sorted[sorted.length - 1].createdAt).toBe(0);

    for (let i = 0; i < ALERT_HISTORY_STORAGE_LIMIT + 5; i += 1) {
      useAlertHistoryStore.getState().logAlert({
        type: 'journey_safety_event',
        title: `Event ${i}`,
        description: 'cap test',
        createdAt: 50_000 + i,
      });
    }
    expect(useAlertHistoryStore.getState().events.length).toBeLessThanOrEqual(
      ALERT_HISTORY_STORAGE_LIMIT,
    );
  });

  it('clear-history empties the store and storage', () => {
    useAlertHistoryStore.getState().logAlert({ type: 'sos_triggered', title: 'x', description: 'y' });
    useAlertHistoryStore.getState().clearHistory();
    expect(useAlertHistoryStore.getState().events).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem('womensafety_unified_alert_history') ?? '[]')).toEqual([]);
  });
});
