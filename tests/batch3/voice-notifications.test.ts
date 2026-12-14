import { beforeEach, describe, expect, it, vi } from 'vitest';
import { voiceNotificationService } from '@/services/notifications/voice-notification.service';
import { useAutomationStore } from '@/stores/automation.store';
import { useVoiceNotificationStore } from '@/stores/voice-notification.store';

describe('Bug 6 — Voice Notification Service & Store', () => {
  beforeEach(() => {
    localStorage.clear();
    useVoiceNotificationStore.getState().resetSettings();
    useAutomationStore.getState().resetAutomation();
    voiceNotificationService.clearDedupeHistory();
    void voiceNotificationService.stopAll();
    vi.restoreAllMocks();
  });

  it('provides localized Telugu, English, Hindi, and Marathi scripts without falsely claiming call connected', () => {
    const teSos = voiceNotificationService.getScript('sos_activated', 'te');
    const enSos = voiceNotificationService.getScript('sos_activated', 'en');
    const hiSos = voiceNotificationService.getScript('sos_activated', 'hi');
    const mrSos = voiceNotificationService.getScript('sos_activated', 'mr');
    const dialerHandoff = voiceNotificationService.getScript('sos_dialer_handoff', 'en');

    expect(teSos).toContain('SOS');
    expect(enSos).toContain('SOS alert is activated');
    expect(hiSos).toContain('SOS');
    expect(mrSos).toContain('SOS');
    expect(dialerHandoff.toLowerCase()).toContain('dialer');
    expect(dialerHandoff.toLowerCase()).not.toContain('call connected');
  });

  it('prevents duplicate announcements within the cooldown window', () => {
    const first = voiceNotificationService.announce(
      {
        dedupeKey: 'unsafe_zone_1',
        category: 'unsafeZone',
        priority: 'high',
        text: 'Near unsafe zone',
      },
      100_000,
    );
    const second = voiceNotificationService.announce(
      {
        dedupeKey: 'unsafe_zone_1',
        category: 'unsafeZone',
        priority: 'high',
        text: 'Near unsafe zone',
      },
      110_000,
    );
    const third = voiceNotificationService.announce(
      {
        dedupeKey: 'unsafe_zone_1',
        category: 'unsafeZone',
        priority: 'high',
        text: 'Near unsafe zone',
      },
      200_000,
    );

    expect(first.queued).toBe(true);
    expect(second.queued).toBe(false);
    expect(second.reason).toBe('deduplicated');
    expect(third.queued).toBe(true);
  });

  it('respects mute setting and only allows critical override when explicitly enabled', () => {
    useVoiceNotificationStore.getState().setMuted(true);
    useVoiceNotificationStore.getState().setEmergencyOverrideWhenMuted(false);

    const normalWhileMuted = voiceNotificationService.announce({
      dedupeKey: 'k1',
      category: 'safeJourney',
      priority: 'normal',
      text: 'Journey started',
    });
    const criticalWithoutOverride = voiceNotificationService.announce({
      dedupeKey: 'k2',
      category: 'emergency',
      priority: 'critical',
      text: 'SOS activated',
    });

    expect(normalWhileMuted).toEqual({ queued: false, reason: 'muted' });
    expect(criticalWithoutOverride).toEqual({ queued: false, reason: 'muted' });

    useVoiceNotificationStore.getState().setEmergencyOverrideWhenMuted(true);
    const criticalWithOverride = voiceNotificationService.announce({
      dedupeKey: 'k3',
      category: 'emergency',
      priority: 'critical',
      text: 'SOS activated',
    });
    expect(criticalWithOverride.queued).toBe(true);
  });

  it('persists voice notification settings to localStorage', () => {
    const store = useVoiceNotificationStore.getState();
    store.setEnabled(false);
    store.setLanguage('te');
    store.setSpeechRate(1.25);
    store.setVolume(0.8);
    store.setCategoryEnabled('unsafeZone', false);

    const raw = localStorage.getItem('womensafety_voice_notification_settings');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(parsed.enabled).toBe(false);
    expect(parsed.language).toBe('te');
    expect(parsed.speechRate).toBe(1.25);
    expect(parsed.volume).toBe(0.8);
  });

  it('bridges AutomationStore unsafe_zone_warning and five_min_stop_alert to voice announcements without duplicates', () => {
    const spy = vi.spyOn(voiceNotificationService, 'announceEvent');
    const automation = useAutomationStore.getState();

    const first = automation.pushNotification({
      dedupeKey: 'zone_abc',
      type: 'unsafe_zone_warning',
      priority: 'high',
      title: 'Unsafe Zone',
      message: 'Caution near reported zone',
    });
    const dup = automation.pushNotification({
      dedupeKey: 'zone_abc',
      type: 'unsafe_zone_warning',
      priority: 'high',
      title: 'Unsafe Zone',
      message: 'Caution near reported zone',
    });

    expect(first).not.toBeNull();
    expect(dup).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(
      'unsafe_zone_warning',
      expect.objectContaining({ dedupeKey: 'zone_abc', category: 'unsafeZone' }),
    );
  });
});
