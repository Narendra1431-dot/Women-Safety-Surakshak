import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSafetyStore } from '@/stores/safety.store';
import { useSOSStore } from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';
import { buildSmsComposerUrl } from '@/utils/sms.utils';

describe('Phase 1 — Emergency Contacts, SOS & Incident Reporting', () => {
  beforeEach(() => {
    localStorage.clear();
    useUserStore.getState().reset();
    useSOSStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('assigns first personal contact as primary and reassigns on removal', () => {
    const store = useUserStore.getState();
    store.addEmergencyContact({ name: 'Mother', phone: '+919811111111', relationship: 'Mother' });
    store.addEmergencyContact({ name: 'Sister', phone: '+919822222222', relationship: 'Sister' });

    let contacts = useUserStore.getState().emergencyContacts;
    expect(contacts).toHaveLength(2);
    expect(contacts[0]?.isPrimary).toBe(true);
    expect(contacts[1]?.isPrimary).toBe(false);

    store.setPrimaryContact(contacts[1]!.id);
    contacts = useUserStore.getState().emergencyContacts;
    expect(contacts[0]?.isPrimary).toBe(false);
    expect(contacts[1]?.isPrimary).toBe(true);

    store.removeEmergencyContact(contacts[1]!.id);
    contacts = useUserStore.getState().emergencyContacts;
    expect(contacts).toHaveLength(1);
    expect(contacts[0]?.isPrimary).toBe(true);
  });

  it('prevents duplicate SOS triggers while active and during cooldown', () => {
    const sos = useSOSStore.getState();
    expect(sos.setActive(true, 'button')).toBe(true);
    expect(sos.setActive(true, 'button')).toBe(false);

    sos.reset();
    sos.startCooldown();
    expect(useSOSStore.getState().setActive(true, 'long_press')).toBe(false);

    useSOSStore.getState().clearCooldown();
    expect(useSOSStore.getState().setActive(true, 'long_press')).toBe(true);
  });

  it('persists activation gesture and SOS event history', () => {
    useSOSStore.getState().setActivationGesture('long_press');
    expect(useSOSStore.getState().activationGesture).toBe('long_press');

    const ev = useSOSStore.getState().addSosEvent({
      triggerMethod: 'long_press',
      status: 'dispatched',
      locationUrl: 'https://maps.google.com/?q=12.97,77.59',
      gpsStatus: 'active',
      recipientCount: 2,
      smsStatus: 'handoff_opened',
    });
    expect(ev.id).toMatch(/^sos_/);
    expect(useSOSStore.getState().sosEvents[0]?.smsStatus).toBe('handoff_opened');
  });

  it('builds valid sms: composer handoff URLs without claiming delivery', () => {
    const url = buildSmsComposerUrl(['+91 98111-11111', '+919822222222'], 'SOS Help');
    expect(url).toContain('sms:+919811111111,+919822222222');
    expect(url).toContain('body=SOS%20Help');
  });

  it('creates, updates, and deletes incidents with ownership enforcement and offline queuing', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    const created = useSafetyStore.getState().submitIncidentReport({
      reportedBy: 'user_1',
      title: 'Broken street light near bus stop',
      description: 'Area is completely dark after 8 PM near gate 2.',
      category: 'poorly_lit',
      latitude: 17.385,
      longitude: 78.4867,
      locationLabel: '17.3850, 78.4867',
      isAnonymous: true,
    });

    expect(created.incidentCode).toMatch(/^SRK-INC-\d{8}-[A-Z0-9]{4}$/);
    expect(created.status).toBe('queued_offline');

    // Another user cannot update or delete
    expect(
      useSafetyStore.getState().updateIncidentReport(created.id, 'user_other', {
        title: 'Tampered',
      }),
    ).toBe(false);
    expect(useSafetyStore.getState().deleteIncidentReport(created.id, 'user_other')).toBe(false);

    // Owner can update and delete
    expect(
      useSafetyStore.getState().updateIncidentReport(created.id, 'user_1', {
        title: 'Broken street light near gate 2',
      }),
    ).toBe(true);
    const updated = useSafetyStore.getState().incidentReports.find((r) => r.id === created.id);
    expect(updated?.title).toBe('Broken street light near gate 2');

    expect(useSafetyStore.getState().deleteIncidentReport(created.id, 'user_1')).toBe(true);
    expect(useSafetyStore.getState().incidentReports.find((r) => r.id === created.id)).toBeUndefined();
  });

  it('tracks honest SMS delivery statuses and retries', () => {
    const rec = useSafetyStore
      .getState()
      .logSmsAlert('sos', ['Mother (+919811111111)'], [], 'loc', 'SOS msg', {
        status: 'handoff_opened',
        recipientPhones: ['+919811111111'],
      });
    expect(rec.status).toBe('handoff_opened');

    useSafetyStore.getState().updateSmsAlertStatus(rec.id, 'failed', 'No signal', true);
    const updated = useSafetyStore.getState().smsHistory.find((s) => s.id === rec.id);
    expect(updated?.status).toBe('failed');
    expect(updated?.failureReason).toBe('No signal');
    expect(updated?.retryCount).toBe(1);
  });
});
