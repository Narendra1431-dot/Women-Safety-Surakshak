import { Info, Map as MapIcon, ShieldCheck, User, Users } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FakeCallScheduler,
  IncomingCallOverlay,
} from '@/components/features/emergency/FakeCallOverlays';
import { SOSCountdownOverlay } from '@/components/features/sos/SOSCountdownOverlay';
import { CalculatorDisguiseScreen } from '@/components/screens/CalculatorDisguiseScreen';
import { CommunityScreen, InfoHubScreen } from '@/components/screens/CommunityAndInfoScreens';
import { HomeScreen } from '@/components/screens/HomeScreen';
import { MapScreen } from '@/components/screens/MapScreen';
import {
  AuthModal,
  ProfileScreen,
  SettingsScreen,
} from '@/components/screens/ProfileAndSettingsScreens';
import { RadarScreen } from '@/components/screens/RadarScreen';
import {
  EmergencyContactsScreen,
  IncidentReportScreen,
  SafeCheckinScreen,
  SilentRecordingScreen,
  SmsAlertHistoryScreen,
} from '@/components/screens/SafetyToolsScreens';
import { LiveLocationScreen, SafeJourneyScreen } from '@/components/screens/TrackingScreens';
import { APP_CONFIG } from '@/constants/config';
import type { AppRoute } from '@/constants/routes';
import { STORAGE_KEYS } from '@/constants/storage';
import { requestFreshLocation, watchLiveLocation } from '@/services/location.service';
import { sirenService } from '@/services/siren.service';
import { useAuthStore } from '@/stores/auth.store';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSOSStore } from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';
import type { Language, User as WomenSafetyUser } from '@/types/user.types';
import { getLocationUrl } from '@/utils/location.utils';
import { buildSOSMessage } from '@/utils/sms.utils';

export default function App(): React.JSX.Element {
  const { t, i18n } = useTranslation();

  const isGuest = useAuthStore((s) => s.isGuest);
  const womenSafetyUser = useAuthStore((s) => s.womenSafetyUser);
  const signInDemoUser = useAuthStore((s) => s.signInDemoUser);
  const setWomenSafetyUser = useAuthStore((s) => s.setWomenSafetyUser);
  const setUser = useAuthStore((s) => s.setUser);
  const setInitialized = useAuthStore((s) => s.setInitialized);

  const contacts = useUserStore((s) => s.emergencyContacts);
  const setEmergencyContacts = useUserStore((s) => s.setEmergencyContacts);

  const isSosActive = useSOSStore((s) => s.isActive);
  const sosCountdown = useSOSStore((s) => s.countdown);
  const isSirenActive = useSOSStore((s) => s.isSirenActive);
  const setSosActive = useSOSStore((s) => s.setActive);
  const setSosCountdown = useSOSStore((s) => s.setCountdown);
  const setSosSending = useSOSStore((s) => s.setSending);
  const setLastOutcome = useSOSStore((s) => s.setLastOutcome);
  const setSirenActive = useSOSStore((s) => s.setSirenActive);
  const resetSos = useSOSStore((s) => s.reset);

  const currentLocation = useLocationStore((s) => s.currentLocation);
  const setCurrentLocation = useLocationStore((s) => s.setCurrentLocation);
  const setGpsStatus = useLocationStore((s) => s.setGpsStatus);

  const logSmsAlert = useSafetyStore((s) => s.logSmsAlert);
  const customSosTemplate = useSafetyStore((s) => s.customSosTemplate);

  const isDisguiseEnabled = useDisguiseStore((s) => s.isEnabled);
  const isDisguiseUnlocked = useDisguiseStore((s) => s.isUnlockedThisSession);
  const setDisguiseEnabled = useDisguiseStore((s) => s.setEnabled);

  const [route, setRoute] = useState<AppRoute>('home');
  const [tapCount, setTapCount] = useState(0);
  const tapResetTimerRef = useRef<number | null>(null);

  const [fakeCallModalOpen, setFakeCallModalOpen] = useState(false);
  const [fakeCallActive, setFakeCallActive] = useState(false);
  const [fakeCallCaller, setFakeCallCaller] = useState('Maa');
  const fakeCallTimeoutRef = useRef<number | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Hydrate initial session, cached contacts, disguise flag & GPS
  useEffect(() => {
    try {
      const savedDisguise = localStorage.getItem(STORAGE_KEYS.DISGUISE_ENABLED) === 'true';
      setDisguiseEnabled(savedDisguise);

      const savedProfileRaw = localStorage.getItem(STORAGE_KEYS.USER_PROFILE_CACHE);
      if (savedProfileRaw) {
        const parsed = JSON.parse(savedProfileRaw) as WomenSafetyUser;
        setWomenSafetyUser(parsed);
        setUser({ uid: parsed.userId, phoneNumber: parsed.phone });
        setInitialized(true);
      } else {
        signInDemoUser('Ananya Sharma', '+919876543210', 'Mumbai', 'en');
      }

      const savedContactsRaw = localStorage.getItem(STORAGE_KEYS.EMERGENCY_CONTACTS_CACHE);
      if (savedContactsRaw) {
        setEmergencyContacts(JSON.parse(savedContactsRaw));
      } else {
        setEmergencyContacts([
          {
            id: 'contact_default_1',
            name: 'Maa (Primary)',
            phone: '+919876543210',
            relationship: 'Mother',
            isPredefined: false,
            order: 7,
          },
        ]);
      }
    } catch {
      signInDemoUser('Ananya Sharma', '+919876543210', 'Mumbai', 'en');
    }

    setGpsStatus('acquiring');
    let active = true;
    void requestFreshLocation().then((result) => {
      if (!active) return;
      if (result.location) {
        setCurrentLocation(result.location, result.source);
      } else {
        setGpsStatus(result.status, result.error);
      }
    });

    const stopWatch = watchLiveLocation(
      (loc, source) => {
        if (active) setCurrentLocation(loc, source);
      },
      (status, error) => {
        if (active && !useLocationStore.getState().currentLocation) {
          setGpsStatus(status, error);
        }
      },
    );

    return () => {
      active = false;
      stopWatch();
      sirenService.stopSiren();
      sirenService.stopRingtone();
      if (tapResetTimerRef.current !== null) window.clearTimeout(tapResetTimerRef.current);
      if (fakeCallTimeoutRef.current !== null) window.clearTimeout(fakeCallTimeoutRef.current);
    };
  }, [
    setCurrentLocation,
    setDisguiseEnabled,
    setEmergencyContacts,
    setGpsStatus,
    setInitialized,
    setUser,
    setWomenSafetyUser,
    signInDemoUser,
  ]);

  const dispatchSOS = useCallback(() => {
    setSosSending(true);
    const locUrl = currentLocation
      ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
      : 'GPS location unavailable (enable Location permission)';
    const personal = contacts.filter((c) => !c.isPredefined);
    const msg = buildSOSMessage(
      womenSafetyUser?.name ?? 'Women Safety User',
      locUrl,
      (i18n.language as Language) || 'en',
      customSosTemplate || null,
      0.82,
    );

    if (personal.length === 0) {
      logSmsAlert('sos', [], [], locUrl, msg);
      setLastOutcome({ sent: 0, failed: 0, error: 'no_contacts', message: msg });
    } else {
      const names = personal.map((c) => `${c.name} (${c.phone})`);
      logSmsAlert('sos', names, [], locUrl, msg);
      setLastOutcome({ sent: personal.length, failed: 0, error: null, message: msg });
    }

    setSosSending(false);
    resetSos();
  }, [
    contacts,
    currentLocation,
    customSosTemplate,
    i18n.language,
    logSmsAlert,
    resetSos,
    setLastOutcome,
    setSosSending,
    womenSafetyUser?.name,
  ]);

  // Countdown tick when SOS is active
  useEffect(() => {
    if (!isSosActive) return;
    if (sosCountdown <= 0) {
      dispatchSOS();
      return;
    }
    const timer = window.setTimeout(() => {
      setSosCountdown(sosCountdown - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [dispatchSOS, isSosActive, setSosCountdown, sosCountdown]);

  const handleSosTap = (): void => {
    const nextCount = tapCount + 1;
    if (tapResetTimerRef.current !== null) {
      window.clearTimeout(tapResetTimerRef.current);
    }
    if (nextCount >= APP_CONFIG.SOS_TAP_COUNT) {
      setTapCount(0);
      setSosActive(true, 'button');
      return;
    }
    setTapCount(nextCount);
    tapResetTimerRef.current = window.setTimeout(() => {
      setTapCount(0);
    }, APP_CONFIG.SOS_TAP_WINDOW_MS);
  };

  const handleToggleSiren = (): void => {
    if (isSirenActive) {
      sirenService.stopSiren();
      setSirenActive(false);
    } else {
      sirenService.startSiren();
      setSirenActive(true);
    }
  };

  const handleScheduleFakeCall = (callerName: string, delaySeconds: number): void => {
    setFakeCallCaller(callerName);
    if (fakeCallTimeoutRef.current !== null) {
      window.clearTimeout(fakeCallTimeoutRef.current);
    }
    if (delaySeconds <= 0) {
      setFakeCallActive(true);
      sirenService.startRingtone();
      return;
    }
    fakeCallTimeoutRef.current = window.setTimeout(() => {
      setFakeCallActive(true);
      sirenService.startRingtone();
    }, delaySeconds * 1000);
  };

  const handleEndFakeCall = (): void => {
    sirenService.stopRingtone();
    setFakeCallActive(false);
  };

  // Show calculator disguise if manually opened or armed & locked
  if (route === 'calculator' || (isDisguiseEnabled && !isDisguiseUnlocked)) {
    return (
      <div className="min-h-screen bg-off-white px-4 py-8 dark:bg-near-black">
        <CalculatorDisguiseScreen onUnlocked={() => setRoute('home')} />
      </div>
    );
  }

  const tabs: Array<{ key: AppRoute; label: string; icon: typeof ShieldCheck; hidden?: boolean }> = [
    { key: 'home', label: t('nav.home'), icon: ShieldCheck },
    { key: 'map', label: t('nav.map'), icon: MapIcon, hidden: isGuest },
    { key: 'community', label: t('nav.community'), icon: Users },
    { key: 'info', label: t('nav.info'), icon: Info },
    { key: 'profile', label: t('nav.profile'), icon: User },
  ];

  const activeTab: AppRoute =
    route === 'nearby-help'
      ? 'map'
      : ['home', 'map', 'community', 'info', 'profile'].includes(route)
        ? route
        : 'home';

  return (
    <div className="min-h-screen bg-off-white text-ink dark:bg-near-black dark:text-off-white">
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-5">
        {route === 'home' && (
          <HomeScreen
            tapCount={tapCount}
            onSosTap={handleSosTap}
            onSosInstant={() => {
              setTapCount(0);
              setSosActive(true, 'button');
            }}
            onOpenFakeCall={() => setFakeCallModalOpen(true)}
            onToggleSiren={handleToggleSiren}
            onNavigate={setRoute}
            onOpenDisguise={() => setRoute('calculator')}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
        {route === 'map' && <MapScreen onOpenRadar={() => setRoute('radar')} />}
        {route === 'nearby-help' && (
          <MapScreen defaultOpenHelp onOpenRadar={() => setRoute('radar')} />
        )}
        {route === 'radar' && <RadarScreen onBack={() => setRoute('map')} />}
        {route === 'community' && <CommunityScreen />}
        {route === 'info' && <InfoHubScreen />}
        {route === 'profile' && (
          <ProfileScreen onNavigate={setRoute} onOpenAuth={() => setAuthModalOpen(true)} />
        )}
        {route === 'emergency-contacts' && (
          <EmergencyContactsScreen onBack={() => setRoute('home')} />
        )}
        {route === 'live-location' && <LiveLocationScreen onBack={() => setRoute('home')} />}
        {route === 'safe-journey' && <SafeJourneyScreen onBack={() => setRoute('home')} />}
        {route === 'safe-checkin' && <SafeCheckinScreen onBack={() => setRoute('home')} />}
        {route === 'silent-recording' && (
          <SilentRecordingScreen onBack={() => setRoute('home')} />
        )}
        {route === 'incident-report' && <IncidentReportScreen onBack={() => setRoute('home')} />}
        {route === 'sms-alert-history' && (
          <SmsAlertHistoryScreen onBack={() => setRoute('profile')} />
        )}
        {route === 'settings' && (
          <SettingsScreen
            onBack={() => setRoute('profile')}
            onOpenDisguise={() => setRoute('calculator')}
          />
        )}
      </main>

      {/* Bottom Tab Navigation (hidden when full-screen Radar is active; preserves 5 tabs) */}
      {route !== 'radar' && (
        <nav
          aria-label="Primary Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-stone/15 bg-white/95 backdrop-blur-md dark:border-dark-border dark:bg-charcoal/95"
        >
        <div className="mx-auto flex max-w-2xl items-center justify-around px-2 py-2">
          {tabs
            .filter((tab) => !tab.hidden)
            .map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setRoute(tab.key)}
                  className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold transition cursor-pointer ${
                    selected
                      ? 'text-shakti-purple'
                      : 'text-stone hover:text-ink dark:text-dark-text-secondary dark:hover:text-off-white'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
        </div>
        </nav>
      )}

      {/* Global Overlays */}
      <SOSCountdownOverlay onCancel={resetSos} onSendNow={dispatchSOS} />

      <FakeCallScheduler
        visible={fakeCallModalOpen}
        onSchedule={handleScheduleFakeCall}
        onClose={() => setFakeCallModalOpen(false)}
      />

      <IncomingCallOverlay
        visible={fakeCallActive}
        callerName={fakeCallCaller}
        onAnswer={() => sirenService.stopRingtone()}
        onDecline={handleEndFakeCall}
      />

      {authModalOpen && <AuthModal onClose={() => setAuthModalOpen(false)} />}
    </div>
  );
}
