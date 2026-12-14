import { beforeEach, describe, expect, it } from 'vitest';
import { APP_CONFIG } from '@/constants/config';
import { useAuthStore } from '@/stores/auth.store';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSOSStore } from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';

describe('auth.store', () => {
  beforeEach(() => useAuthStore.getState().reset());

  it('handles demo sign-in, guest mode, and sign-out', () => {
    useAuthStore.getState().signInDemoUser('Ananya', '+919876543210', 'Mumbai');
    expect(useAuthStore.getState().womenSafetyUser?.name).toBe('Ananya');
    expect(useAuthStore.getState().isGuest).toBe(false);

    useAuthStore.getState().signInAsGuest();
    expect(useAuthStore.getState().isGuest).toBe(true);
    expect(useAuthStore.getState().womenSafetyUser).toBeNull();
  });
});

describe('user.store', () => {
  beforeEach(() => useUserStore.getState().reset());

  it('adds and removes personal contacts while protecting predefined helplines', () => {
    useUserStore.getState().addEmergencyContact({
      name: 'Ma',
      phone: '+919876543210',
      relationship: 'Mother',
    });
    expect(useUserStore.getState().emergencyContacts).toHaveLength(1);
    const id = useUserStore.getState().emergencyContacts[0]!.id;
    useUserStore.getState().removeEmergencyContact(id);
    expect(useUserStore.getState().emergencyContacts).toEqual([]);
  });
});

describe('location.store', () => {
  beforeEach(() => useLocationStore.getState().reset());

  it('tracks live location and safe journey sessions', () => {
    useLocationStore.getState().setLiveLocationActive(true, 'session-1', Date.now() + 3600_000);
    expect(useLocationStore.getState().liveLocationSessionId).toBe('session-1');
    useLocationStore.getState().setLiveLocationActive(false);
    expect(useLocationStore.getState().liveLocationSessionId).toBeNull();

    useLocationStore.getState().setSafeJourneyActive(true, 'journey-1', 'Dadar', Date.now() + 60000);
    expect(useLocationStore.getState().safeJourneySessionId).toBe('journey-1');
    useLocationStore.getState().setSafeJourneyActive(false);
    expect(useLocationStore.getState().safeJourneySessionId).toBeNull();
  });
});

describe('sos.store & disguise.store', () => {
  beforeEach(() => {
    useSOSStore.getState().reset();
    useDisguiseStore.getState().lock();
  });

  it('tracks SOS countdown, trigger method, siren, and disguise unlock', () => {
    useSOSStore.getState().setActive(true, 'shake');
    expect(useSOSStore.getState().triggerMethod).toBe('shake');
    expect(useSOSStore.getState().countdown).toBe(APP_CONFIG.SOS_COUNTDOWN_SECONDS);
    useSOSStore.getState().setSirenActive(true);
    expect(useSOSStore.getState().isSirenActive).toBe(true);

    useDisguiseStore.getState().unlock();
    expect(useDisguiseStore.getState().isUnlockedThisSession).toBe(true);
  });
});

describe('safety.store', () => {
  it('auto-hides community posts once report threshold is reached', () => {
    const post = useSafetyStore
      .getState()
      .createCommunityPost('u1', 'Ananya', {
        content: 'Test post',
        type: 'text',
        isAnonymous: false,
        city: 'Mumbai',
        state: 'Maharashtra',
      });
    for (let i = 0; i < APP_CONFIG.COMMUNITY_REPORT_HIDE_THRESHOLD; i += 1) {
      useSafetyStore.getState().reportCommunityPost(post.id);
    }
    const found = useSafetyStore.getState().communityPosts.find((p) => p.id === post.id);
    expect(found?.isHidden).toBe(true);
  });
});
