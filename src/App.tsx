import { Info, Map as MapIcon, ShieldCheck, User, Users } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckInReminderModal } from '@/components/features/checkin/CheckInReminderModal';
import {
  FakeCallScheduler,
  IncomingCallOverlay,
} from '@/components/features/emergency/FakeCallOverlays';
import { AutomationPopupStack } from '@/components/features/notifications/AutomationPopupStack';
import { SOSCountdownOverlay } from '@/components/features/sos/SOSCountdownOverlay';
import { EmergencyAlertPopup } from '@/components/radar/EmergencyAlertPopup';
import { CalculatorDisguiseScreen } from '@/components/screens/CalculatorDisguiseScreen';
import { CommunityScreen, InfoHubScreen } from '@/components/screens/CommunityAndInfoScreens';
import { CloudSyncScreen } from '@/components/screens/CloudSyncScreen';
import { DiagnosticsScreen } from '@/components/screens/DiagnosticsScreen';
import { DownloadScreen } from '@/components/screens/DownloadScreen';
import { HomeScreen } from '@/components/screens/HomeScreen';
import { MapScreen } from '@/components/screens/MapScreen';
import {
  AuthModal,
  ProfileScreen,
} from '@/components/screens/ProfileAndSettingsScreens';
import { SafetySettingsScreen } from '@/components/screens/SafetySettingsScreen';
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
import {
  evaluateUnsafeZoneProximity,
  UNSAFE_REENTRY_COOLDOWN_MS,
} from '@/services/automation/automation.engine';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import {
  buildCheckInEscalationMessage,
  shouldTriggerAutoEscalation,
} from '@/services/checkin/checkin.engine';
import { requestFreshLocation, watchLiveLocation } from '@/services/location.service';
import { cloudSyncService } from '@/services/cloud/cloud-sync.service';
import { startWalkingMonitor } from '@/services/motion/walking.detector';
import { voiceNotificationService } from '@/services/notifications/voice-notification.service';
import { sirenService } from '@/services/siren.service';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';
import { collectSosTelemetryNonBlocking } from '@/services/sos/sos-telemetry';
import { useAlertHistoryStore } from '@/stores/alert-history.store';
import { useAuthStore } from '@/stores/auth.store';
import { useAutomationStore } from '@/stores/automation.store';
import { useBatteryStore } from '@/stores/battery.store';
import { useDisguiseStore } from '@/stores/disguise.store';
import { useLocationStore } from '@/stores/location.store';
import { useRadarStore } from '@/stores/radar.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';
import {
  type CallWorkflowState,
  type SmsRecipientResult,
  type SmsWorkflowState,
  useSOSStore,
} from '@/stores/sos.store';
import { useUserStore } from '@/stores/user.store';
import type { Language, User as WomenSafetyUser } from '@/types/user.types';
import { getLocationUrl } from '@/utils/location.utils';
import {
  isEmergencyShortcode,
  maskPhone,
  validateEmergencyDialTarget,
} from '@/utils/phone.utils';
import {
  buildEnhancedSOSMessage,
  buildSmsComposerUrl,
  openSmsComposer,
  type SOSLocationStatus,
} from '@/utils/sms.utils';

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
  const incomingSosAlerts = useRadarStore((s) => s.incomingSosAlerts);
  const dismissedSosEventIds = useRadarStore((s) => s.dismissedSosEventIds);
  const acknowledgedSosEventIds = useRadarStore((s) => s.acknowledgedSosEventIds);
  const registerTriggerTap = useSOSStore((s) => s.registerTriggerTap);
  const resetTriggerCount = useSOSStore((s) => s.resetTriggerCount);
  const executeDialerHandoffOnce = useSOSStore((s) => s.executeDialerHandoffOnce);
  const executePrimaryCallOnce = useSOSStore((s) => s.executePrimaryCallOnce);
  const markIncidentDispatched = useSOSStore((s) => s.markIncidentDispatched);
  const setSosCountdown = useSOSStore((s) => s.setCountdown);
  const setSosSending = useSOSStore((s) => s.setSending);
  const setLastOutcome = useSOSStore((s) => s.setLastOutcome);
  const setSirenActive = useSOSStore((s) => s.setSirenActive);
  const addSosEvent = useSOSStore((s) => s.addSosEvent);
  const updateSosEvent = useSOSStore((s) => s.updateSosEvent);
  const startCooldown = useSOSStore((s) => s.startCooldown);
  const resetSos = useSOSStore((s) => s.reset);

  const currentLocation = useLocationStore((s) => s.currentLocation);
  const isLiveLocationActive = useLocationStore((s) => s.isLiveLocationActive);
  const isSafeJourneyActive = useLocationStore((s) => s.isSafeJourneyActive);
  const gpsStatus = useLocationStore((s) => s.gpsStatus);
  const setCurrentLocation = useLocationStore((s) => s.setCurrentLocation);
  const setGpsStatus = useLocationStore((s) => s.setGpsStatus);

  const logSmsAlert = useSafetyStore((s) => s.logSmsAlert);
  const customSosTemplate = useSafetyStore((s) => s.customSosTemplate);
  const syncPendingIncidents = useSafetyStore((s) => s.syncPendingIncidents);
  const checkInActive = useSafetyStore((s) => s.checkInActive);
  const checkInState = useSafetyStore((s) => s.checkInState);
  const nextCheckInAt = useSafetyStore((s) => s.nextCheckInAt);
  const nextRepeatReminderAt = useSafetyStore((s) => s.nextRepeatReminderAt);
  const processCheckInLocationFix = useSafetyStore((s) => s.processCheckInLocationFix);
  const triggerCheckInReminder = useSafetyStore((s) => s.triggerCheckInReminder);
  const respondToCheckIn = useSafetyStore((s) => s.respondToCheckIn);
  const recordCheckInEscalation = useSafetyStore((s) => s.recordCheckInEscalation);
  const updateCheckInEscalation = useSafetyStore((s) => s.updateCheckInEscalation);
  const motionMonitoringEnabled = useSafetyStore((s) => s.motionMonitoringEnabled);
  const reportMotionReading = useSafetyStore((s) => s.reportMotionReading);

  const isDisguiseEnabled = useDisguiseStore((s) => s.isEnabled);
  const isDisguiseUnlocked = useDisguiseStore((s) => s.isUnlockedThisSession);
  const setDisguiseEnabled = useDisguiseStore((s) => s.setEnabled);

  const [routeStack, setRouteStack] = useState<AppRoute[]>(() => {
    if (typeof window !== 'undefined' && window.location?.pathname === '/download') {
      return ['home', 'download'];
    }
    return ['home'];
  });
  const route = routeStack[routeStack.length - 1] ?? 'home';
  const [tapCount, setTapCount] = useState(0);
  const tapResetTimerRef = useRef<number | null>(null);

  const navigateTo = useCallback((nextRoute: AppRoute) => {
    setRouteStack((prev) => {
      const current = prev[prev.length - 1];
      if (current === nextRoute) return prev;
      return [...prev.slice(-15), nextRoute];
    });
  }, []);

  const goBack = useCallback(() => {
    setRouteStack((prev) => {
      if (prev.length <= 1) return ['home'];
      return prev.slice(0, -1);
    });
  }, []);

  const [fakeCallModalOpen, setFakeCallModalOpen] = useState(false);
  const [fakeCallActive, setFakeCallActive] = useState(false);
  const [fakeCallCaller, setFakeCallCaller] = useState('Maa');
  const [fakeCallNumber, setFakeCallNumber] = useState('Simulated Safety Call');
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
        signInDemoUser('SURAKSHAK User', '', '', 'en');
      }

      const savedContactsRaw = localStorage.getItem(STORAGE_KEYS.EMERGENCY_CONTACTS_CACHE);
      if (savedContactsRaw) {
        setEmergencyContacts(JSON.parse(savedContactsRaw));
      } else {
        setEmergencyContacts([]);
      }
    } catch {
      signInDemoUser('SURAKSHAK User', '', '', 'en');
    }

    setGpsStatus('acquiring');
    cloudSyncService.init();
    let active = true;
    void requestFreshLocation().then((result) => {
      if (!active) return;
      if (result.location) {
        setCurrentLocation(result.location, result.source);
      } else {
        setGpsStatus(result.status, result.error);
      }
    });

    if (isAndroidNativeApp()) {
      void SurakshakNative.addListener('onSmsDeliveryStatus', (ev) => {
        useSOSStore.getState().updateSmsRecipientStatus(ev.incidentId, ev.phone, ev.status);
      });
    }

    return () => {
      active = false;
      sirenService.stopSiren();
      sirenService.stopRingtone();
      void voiceNotificationService.dispose();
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

  // Safe Check-In Escalation helper (reuses contact + sms: handoff + server logging)
  const triggerCheckInEscalation = useCallback(
    (triggerReason: 'help_requested' | 'missed_checkin_auto_escalation') => {
      const safety = useSafetyStore.getState();
      const personal = contacts.filter((c) => !c.isPredefined);
      const phones = personal.map((c) => c.phone);
      const names = personal.map((c) => `${c.name} (${c.phone})`);
      const locUrl =
        safety.checkInConfig.locationSharingEnabled && currentLocation
          ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
          : 'Location sharing disabled or GPS unavailable';
      const msg = buildCheckInEscalationMessage(
        womenSafetyUser?.name || 'SURAKSHAK User',
        locUrl,
        (i18n.language as Language) || 'en',
        safety.checkInConfig.locationSharingEnabled,
      );

      let status: 'requested' | 'handoff_opened' | 'failed' = 'requested';
      let smsComposerUrl: string | undefined;
      if (phones.length === 0) {
        status = 'failed';
      } else {
        const handoff = openSmsComposer(phones, msg);
        smsComposerUrl = handoff.url;
        status = handoff.opened ? 'handoff_opened' : 'requested';
        logSmsAlert('checkin_missed', names, [], locUrl, msg, {
          status: handoff.opened ? 'handoff_opened' : 'draft_requested',
          recipientPhones: phones,
        });
      }

      const attempt = recordCheckInEscalation({
        sessionId: safety.checkInSessionId ?? 'local_session',
        triggerReason,
        status,
        recipientPhones: phones,
        locationUrl: locUrl,
        smsComposerUrl,
        error: phones.length === 0 ? 'No emergency contacts configured' : undefined,
        serverSynced: false,
      });

      // Bug 10: unified alert history — stationary/missed check-in escalation + SMS handoff record
      useAlertHistoryStore.getState().logAlert({
        type: triggerReason === 'missed_checkin_auto_escalation' ? 'stationary_alert' : 'sms_handoff',
        title:
          triggerReason === 'missed_checkin_auto_escalation'
            ? 'Stationary Alert Escalated'
            : 'Help Requested from Check-In',
        description:
          status === 'failed'
            ? 'Escalation failed: no emergency contacts configured.'
            : `SMS composer ${status === 'handoff_opened' ? 'opened' : 'prepared'} for ${phones.length} contact(s). Delivery is not confirmed by the app.`,
        relatedId: attempt.sessionId,
        location: currentLocation
          ? { latitude: currentLocation.latitude, longitude: currentLocation.longitude }
          : null,
        deliveryStatus:
          status === 'failed' ? 'failed' : status === 'handoff_opened' ? 'handoff_started' : 'pending',
        contactsSummary:
          personal.length > 0
            ? personal.map((c) => `${c.name} (${maskPhone(c.phone)})`).join(', ')
            : null,
        dedupeKey: `checkin_escalation_${attempt.id}`,
        language: (i18n.language as Language) || 'en',
      });

      const userId = womenSafetyUser?.userId ?? 'guest_user';
      if (typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        void fetch('/api/checkin/escalations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': userId,
          },
          body: JSON.stringify({
            id: attempt.id,
            sessionId: attempt.sessionId,
            timestamp: attempt.timestamp,
            triggerReason: attempt.triggerReason,
            status: attempt.status,
            recipientCount: phones.length,
            locationShared: safety.checkInConfig.locationSharingEnabled,
          }),
        })
          .then((res) => {
            if (res.ok) {
              updateCheckInEscalation(attempt.id, { serverSynced: true });
            }
          })
          .catch(() => undefined);
      }
    },
    [
      contacts,
      currentLocation,
      i18n.language,
      logSmsAlert,
      recordCheckInEscalation,
      updateCheckInEscalation,
      womenSafetyUser?.name,
      womenSafetyUser?.userId,
    ],
  );

  // Feed live GPS fixes to Safe Check-In stationary detector
  useEffect(() => {
    if (!checkInActive || !currentLocation) return;
    const now = Date.now();
    const { stationaryTriggered } = processCheckInLocationFix(currentLocation, now);
    if (stationaryTriggered) {
      triggerCheckInReminder('stationary_5min', now);
      useAutomationStore.getState().pushNotification(
        {
          dedupeKey: `stationary_5min_${Math.floor(now / 60_000)}`,
          type: 'five_min_stop_alert',
          priority: 'high',
          title: 'Stationary Alert (5 min)',
          message: 'You appear stationary for 5 minutes. Confirm you are safe or request help.',
          primaryActionLabel: "I'm Safe",
          secondaryActionLabel: 'Need Help',
        },
        now,
      );
    }
  }, [checkInActive, currentLocation, processCheckInLocationFix, triggerCheckInReminder]);

  // Periodic Safe Check-In timer, 5-min stationary ticker, journey deadline & live-location expiry
  useEffect(() => {
    if (!checkInActive && !isSafeJourneyActive && !isLiveLocationActive) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const safety = useSafetyStore.getState();
      const locState = useLocationStore.getState();

      // Bug 07 & 09: advance stationary duration even when GPS hasn't emitted a new coordinate
      if (safety.checkInActive && safety.tickStationaryElapsed(now)) {
        triggerCheckInReminder('stationary_5min', now);
        useAutomationStore.getState().pushNotification(
          {
            dedupeKey: `stationary_5min_${Math.floor(now / 60_000)}`,
            type: 'five_min_stop_alert',
            priority: 'high',
            title: 'Stationary Alert (5 min)',
            message: 'You appear stationary for 5 minutes. Confirm you are safe or request help.',
            primaryActionLabel: "I'm Safe",
            secondaryActionLabel: 'Need Help',
          },
          now,
        );
        return;
      }

      // Bug 08: Safe Journey deadline completion response
      if (
        locState.isSafeJourneyActive &&
        locState.safeJourneyDeadline &&
        now >= locState.safeJourneyDeadline
      ) {
        const jId = locState.safeJourneySessionId ?? 'active';
        useAutomationStore.getState().pushNotification(
          {
            dedupeKey: `journey_timer_${jId}`,
            type: 'five_min_stop_alert',
            priority: 'high',
            title: 'Safe Journey Check-In Due',
            message: 'Your Safe Journey timer completed. Confirm you arrived safely or request help.',
            primaryActionLabel: "I'm Safe",
            secondaryActionLabel: 'Need Help',
          },
          now,
        );
        if (safety.checkInActive && safety.checkInState === 'monitoring') {
          triggerCheckInReminder('interval_elapsed', now);
        }
      }

      // Bug 08: Live Location expiry cleanup
      if (
        locState.isLiveLocationActive &&
        locState.liveLocationExpiresAt &&
        now >= locState.liveLocationExpiresAt
      ) {
        locState.setLiveLocationActive(false);
      }

      if (
        safety.checkInActive &&
        safety.checkInState === 'monitoring' &&
        safety.nextCheckInAt &&
        now >= safety.nextCheckInAt
      ) {
        triggerCheckInReminder('interval_elapsed', now);
        return;
      }
      if (
        safety.checkInActive &&
        safety.checkInState === 'reminder_pending' &&
        safety.nextRepeatReminderAt &&
        now >= safety.nextRepeatReminderAt
      ) {
        triggerCheckInReminder('repeat_reminder', now);
        const updated = useSafetyStore.getState();
        if (
          shouldTriggerAutoEscalation({
            state: updated.checkInState,
            autoEscalateConsent: updated.checkInConfig.autoEscalateConsent,
            consentAcceptedAt: updated.checkInConfig.consentAcceptedAt,
            missedCount: updated.checkInMissedCount,
            maxMissedReminders: updated.checkInConfig.maxMissedReminders,
            lastEscalationAt: updated.lastEscalationAt,
            nowMs: now,
          })
        ) {
          triggerCheckInEscalation('missed_checkin_auto_escalation');
        }
      }
    }, 1000);
    const syncCheckInOnResume = async (): Promise<void> => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      const safety = useSafetyStore.getState();
      if (isAndroidNativeApp()) {
        try {
          const nativeState = await SurakshakNative.getCheckinServiceState();
          if (nativeState.pendingAction === 'safe') {
            safety.respondToCheckIn('safe', now);
            return;
          }
          if (nativeState.pendingAction === 'help') {
            safety.respondToCheckIn('help', now);
            triggerCheckInEscalation('help_requested');
            return;
          }
          if (nativeState.pendingAction === 'cancel') {
            safety.respondToCheckIn('cancel', now);
            return;
          }
        } catch {
          // ignore native state sync error
        }
      }
      if (safety.checkInActive && safety.tickStationaryElapsed(now)) {
        triggerCheckInReminder('stationary_5min', now);
      } else if (
        safety.checkInActive &&
        safety.checkInState === 'monitoring' &&
        safety.nextCheckInAt &&
        now >= safety.nextCheckInAt
      ) {
        triggerCheckInReminder('interval_elapsed', now);
      }
    };

    void syncCheckInOnResume();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', syncCheckInOnResume);
    }

    return () => {
      window.clearInterval(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', syncCheckInOnResume);
      }
    };
  }, [
    checkInActive,
    checkInState,
    isLiveLocationActive,
    isSafeJourneyActive,
    nextCheckInAt,
    nextRepeatReminderAt,
    triggerCheckInEscalation,
    triggerCheckInReminder,
  ]);
  useEffect(() => {
    const userId = womenSafetyUser?.userId ?? 'guest_user';
    const handleOnline = (): void => {
      void syncPendingIncidents(userId);
      void useRadarStore.getState().flushOfflineMessages(userId);
    };
    useRadarStore.getState().connectRadarStream(userId);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
      useRadarStore.getState().disconnectRadarStream();
    };
  }, [syncPendingIncidents, womenSafetyUser?.userId]);

  // Central Automation Engine: Unsafe Zone proximity & GPS status monitoring
  const unsafeAreas = useSafetyStore((s) => s.unsafeAreas);
  const alertedUnsafeZones = useAutomationStore((s) => s.alertedUnsafeZones);
  const pushAutomationNotification = useAutomationStore((s) => s.pushNotification);
  const markUnsafeZoneAlerted = useAutomationStore((s) => s.markUnsafeZoneAlerted);
  const dismissAutomationNotification = useAutomationStore((s) => s.dismissNotification);

  useEffect(() => {
    const activeSafetySession = isSafeJourneyActive || isLiveLocationActive || checkInActive;
    if (!activeSafetySession || !currentLocation) return;

    const matches = evaluateUnsafeZoneProximity(
      currentLocation,
      unsafeAreas,
      alertedUnsafeZones,
      Date.now(),
    );
    for (const match of matches.slice(0, 1)) {
      markUnsafeZoneAlerted(match.area.id, Date.now());
      pushAutomationNotification({
        dedupeKey: `unsafe_${match.area.id}_${Math.floor(Date.now() / UNSAFE_REENTRY_COOLDOWN_MS)}`,
        type: 'unsafe_zone_warning',
        priority: 'high',
        title: match.isVerified ? 'Verified Unsafe Zone Nearby' : 'Unverified Safety Report Nearby',
        message: `${match.area.title} (${match.area.category.replace('_', ' ')})`,
        distanceLabel: `${match.distanceMeters} m away`,
        primaryActionLabel: 'View Details',
        secondaryActionLabel: 'Dismiss',
        payload: { areaId: match.area.id },
      });
      // Bug 10: unified alert history — unsafe-zone proximity
      useAlertHistoryStore.getState().logAlert({
        type: 'unsafe_zone_proximity',
        title: match.isVerified ? 'Verified Unsafe Zone Nearby' : 'Unverified Safety Report Nearby',
        description: `${match.area.title} — ${match.distanceMeters} m away.`,
        relatedId: match.area.id,
        location: {
          latitude: currentLocation.latitude,
          longitude: currentLocation.longitude,
        },
        deliveryStatus: 'pending',
        dedupeKey: `unsafe_hist_${match.area.id}_${Math.floor(Date.now() / UNSAFE_REENTRY_COOLDOWN_MS)}`,
      });
    }
  }, [
    alertedUnsafeZones,
    checkInActive,
    currentLocation,
    isLiveLocationActive,
    isSafeJourneyActive,
    markUnsafeZoneAlerted,
    pushAutomationNotification,
    unsafeAreas,
  ]);

  // Run continuous GPS watch only when an active location feature needs it
  useEffect(() => {
    const needsLiveWatch =
      isLiveLocationActive ||
      isSafeJourneyActive ||
      checkInActive ||
      route === 'map' ||
      route === 'nearby-help';
    if (!needsLiveWatch) return;

    let active = true;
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
    if (isAndroidNativeApp()) {
      void SurakshakNative.addListener('onSmsDeliveryStatus', (ev) => {
        useSOSStore.getState().updateSmsRecipientStatus(ev.incidentId, ev.phone, ev.status);
      });
    }

    return () => {
      active = false;
      stopWatch();
    };
  }, [checkInActive, isLiveLocationActive, route, setCurrentLocation, setGpsStatus]);

  // Bug 5: Smart Adaptive Battery Monitor & SOS Priority Override
  useEffect(() => {
    void useBatteryStore.getState().initializeBatteryMonitor();
    return () => {
      useBatteryStore.getState().disposeBatteryMonitor();
    };
  }, []);

  useEffect(() => {
    useBatteryStore.getState().setSosActive(isSosActive);
  }, [isSosActive]);

  // Feature 1: Android hardware Back & swipe-back handler
  useEffect(() => {
    const handleHardwareBack = (): void => {
      if (authModalOpen) {
        setAuthModalOpen(false);
        return;
      }
      if (fakeCallModalOpen) {
        setFakeCallModalOpen(false);
        return;
      }
      if (fakeCallActive) {
        sirenService.stopRingtone();
        setFakeCallActive(false);
        return;
      }
      if (isSosActive) {
        resetSos();
        return;
      }
      if (isDisguiseEnabled && !isDisguiseUnlocked) {
        if (isAndroidNativeApp()) {
          void SurakshakNative.moveTaskToBack();
        }
        return;
      }
      if (routeStack.length > 1) {
        goBack();
        return;
      }
      if (route !== 'home') {
        navigateTo('home');
        return;
      }
      if (isAndroidNativeApp()) {
        void SurakshakNative.moveTaskToBack();
      }
    };

    window.addEventListener('surakshakHardwareBack', handleHardwareBack);
    return () => window.removeEventListener('surakshakHardwareBack', handleHardwareBack);
  }, [
    authModalOpen,
    fakeCallActive,
    fakeCallModalOpen,
    goBack,
    isDisguiseEnabled,
    isDisguiseUnlocked,
    isSosActive,
    navigateTo,
    resetSos,
    route,
    routeStack.length,
  ]);

  // Feature 4: Real-time Walking Detection (active during Safe Check-In or when manually enabled)
  useEffect(() => {
    if (!checkInActive && !motionMonitoringEnabled) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void startWalkingMonitor((reading) => {
      if (!cancelled) {
        reportMotionReading(reading);
      }
    }).then((stopFn) => {
      if (cancelled) {
        stopFn();
      } else {
        cleanup = stopFn;
      }
    });
    if (isAndroidNativeApp()) {
      void SurakshakNative.addListener('onSmsDeliveryStatus', (ev) => {
        useSOSStore.getState().updateSmsRecipientStatus(ev.incidentId, ev.phone, ev.status);
      });
    }

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [checkInActive, motionMonitoringEnabled, reportMotionReading]);

  // Auto-sync queued offline incident reports when internet returns
  useEffect(() => {
    const userId = womenSafetyUser?.userId ?? 'guest_user';
    const handleOnline = (): void => {
      void syncPendingIncidents(userId);
      void useRadarStore.getState().flushOfflineMessages(userId);
    };
    useRadarStore.getState().connectRadarStream(userId);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
      useRadarStore.getState().disconnectRadarStream();
    };
  }, [syncPendingIncidents, womenSafetyUser?.userId]);

  useEffect(() => {
    if (!isAndroidNativeApp()) return;
    let removeFn: (() => Promise<void>) | null = null;
    void SurakshakNative.addListener('onSmsDeliveryStatus', (ev) => {
      useSOSStore.getState().updateSmsRecipientStatus(ev.incidentId, ev.phone, ev.status);
    }).then((h) => {
      removeFn = () => h.remove();
    });

    return () => {
      if (removeFn) void removeFn();
    };
  }, []);

  const dispatchSOS = useCallback(async () => {
    const sosState = useSOSStore.getState();
    if (sosState.isSending) return;
    const incidentId = sosState.machine.incidentId ?? `SRK-SOS-${Date.now()}`;
    if (!markIncidentDispatched(incidentId)) {
      return;
    }
    setSosSending(true);

    // Bug 03: Suppress all unwanted voice/tone/Fake Call audio immediately on SOS
    sosAudioSuppressor.activate(incidentId);
    sirenService.stopRingtone();
    if (fakeCallTimeoutRef.current !== null) {
      window.clearTimeout(fakeCallTimeoutRef.current);
      fakeCallTimeoutRef.current = null;
    }
    setFakeCallModalOpen(false);
    setFakeCallActive(false);

    // Obtain fresh GPS coordinates if missing or stale (>30s), never blocking SOS
    let resolvedLoc = currentLocation;
    const existingSource = useLocationStore.getState().locationSource;
    let resolvedLocationStatus: SOSLocationStatus = resolvedLoc
      ? Date.now() - resolvedLoc.timestamp <= 30_000 && existingSource !== 'last_known'
        ? 'fresh'
        : 'last_known'
      : 'unavailable';

    if (!resolvedLoc || Date.now() - resolvedLoc.timestamp > 30_000) {
      try {
        const freshFix = await Promise.race([
          requestFreshLocation(),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
        ]);
        if (freshFix?.location) {
          resolvedLoc = freshFix.location;
          resolvedLocationStatus = freshFix.source === 'last_known' ? 'last_known' : 'fresh';
          setCurrentLocation(freshFix.location, freshFix.source);
        } else if (resolvedLoc) {
          resolvedLocationStatus = 'last_known';
        }
      } catch {
        resolvedLocationStatus = resolvedLoc ? 'last_known' : 'unavailable';
      }
    }

    // Collect optional battery & safe device telemetry without ever blocking or failing SOS
    const telemetry = await collectSosTelemetryNonBlocking(250);

    const locUrl = resolvedLoc
      ? getLocationUrl(resolvedLoc.latitude, resolvedLoc.longitude)
      : null;
    const personal = contacts.filter((c) => !c.isPredefined);
    const primaryContact =
      personal.find((c) => c.isPrimary && c.callEnabled !== false) ??
      personal.find((c) => c.callEnabled !== false) ??
      personal[0];
    const safetySettings = useSafetySettingsStore.getState();
    const dialTarget =
      primaryContact?.phone ||
      safetySettings.configuredEmergencyNumber ||
      APP_CONFIG.CONFIGURED_SOS_CALL_NUMBER;
    const targetValidation = validateEmergencyDialTarget(dialTarget);
    const requiresExplicitConfirm =
      targetValidation.formatCategory === 'non_standard_configured' &&
      !safetySettings.emergencyNumberVerifiedByUser;

    const msg = buildEnhancedSOSMessage({
      name: womenSafetyUser?.name || 'SURAKSHAK User',
      language: (i18n.language as Language) || 'en',
      incidentId,
      locationUrl: locUrl,
      latitude: resolvedLoc?.latitude ?? null,
      longitude: resolvedLoc?.longitude ?? null,
      accuracyMeters: resolvedLoc?.accuracy ?? null,
      locationTimestamp: resolvedLoc?.timestamp ?? null,
      locationStatus: resolvedLocationStatus,
      batteryPercent: telemetry.batteryPercent,
      isCharging: telemetry.isCharging,
      batteryHealth: telemetry.batteryHealth,
      deviceManufacturer: telemetry.deviceManufacturer,
      deviceModel: telemetry.deviceModel,
      installationId: telemetry.installationId,
      customTemplate: customSosTemplate || null,
    });
    const alertLocUrl = locUrl ?? 'GPS location unavailable (enable Location permission)';

    const triggerMethod = sosState.triggerMethod ?? 'button';
    let smsRecordId: string | undefined;
    let smsStatus: 'sent' | 'handoff_opened' | 'draft_requested' | 'failed' = 'draft_requested';
    let smsState: SmsWorkflowState = 'PENDING';
    let smsMode: 'direct_sms' | 'composer_fallback' | 'none' = 'none';
    let smsComposerUrl: string | undefined;
    let recipientResults: SmsRecipientResult[] = [];

    const smsEligibleContacts = personal.filter((c) => c.smsEnabled !== false);
    const configuredSmsEligible =
      smsEligibleContacts.length === 0 &&
      targetValidation.valid &&
      !isEmergencyShortcode(dialTarget) &&
      !requiresExplicitConfirm;

    const smsTargets =
      smsEligibleContacts.length > 0
        ? smsEligibleContacts.map((c) => ({ name: c.name, phone: c.phone }))
        : configuredSmsEligible
          ? [{ name: 'Configured Emergency', phone: dialTarget }]
          : [];

    // 1. Independent Automatic SMS Workflow
    if (smsTargets.length === 0) {
      const rec = logSmsAlert('sos', [], [], alertLocUrl, msg, {
        status: 'failed',
        failureReason: requiresExplicitConfirm
          ? 'Configured emergency number requires verification before SMS/dialer handoff'
          : 'No eligible SMS contacts configured',
      });
      smsRecordId = rec.id;
      smsStatus = 'failed';
      smsState = requiresExplicitConfirm ? 'USER_ACTION_REQUIRED' : 'FAILED';
    } else {
      const names = smsTargets.map((c) => `${c.name} (${c.phone})`);
      const phones = smsTargets.map((c) => c.phone);
      let directSmsAttempted = false;
      let smsPermissionDenied = false;

      if (safetySettings.autoDirectSmsEnabled && isAndroidNativeApp()) {
        try {
          const directRes = await SurakshakNative.sendDirectSms({
            incidentId,
            recipients: phones,
            message: msg,
          });
          if (directRes.status === 'PERMISSION_REQUIRED') {
            smsPermissionDenied = true;
          } else if (directRes.status === 'SENDING' || directRes.status === 'SENT') {
            directSmsAttempted = true;
            smsMode = 'direct_sms';
            smsState = directRes.status;
            smsStatus = 'sent';
            recipientResults = smsTargets.map((t) => ({
              phone: t.phone,
              name: t.name,
              status: directRes.failedRecipients?.includes(t.phone) ? 'FAILED' : directRes.status,
            }));
          }
        } catch {
          // Fall through to authorized composer fallback
        }
      }

      if (!directSmsAttempted) {
        const handoff = openSmsComposer(phones, msg);
        smsComposerUrl = handoff.url || buildSmsComposerUrl(phones, msg);
        smsMode = 'composer_fallback';
        smsStatus = handoff.opened ? 'handoff_opened' : 'draft_requested';
        smsState = smsPermissionDenied ? 'PERMISSION_REQUIRED' : 'USER_ACTION_REQUIRED';
        recipientResults = smsTargets.map((t) => ({
          phone: t.phone,
          name: t.name,
          status: smsPermissionDenied ? 'PERMISSION_REQUIRED' : 'USER_ACTION_REQUIRED',
        }));
      }

      const rec = logSmsAlert('sos', names, [], alertLocUrl, msg, {
        status: smsStatus,
        recipientPhones: phones,
      });
      smsRecordId = rec.id;
    }

    // 2. Independent Primary Contact Call Workflow
    let callState: CallWorkflowState = 'PENDING';
    let dialerResult: Awaited<ReturnType<typeof executeDialerHandoffOnce>> = null;
    let dialerStatus: 'dialer_opened' | 'dialer_unavailable' | 'invalid_number' | 'confirmation_required' | undefined;

    if (requiresExplicitConfirm) {
      callState = 'USER_ACTION_REQUIRED';
      dialerStatus = 'confirmation_required';
    } else if (!safetySettings.autoPrimaryCallEnabled) {
      callState = 'USER_ACTION_REQUIRED';
      dialerResult = await executeDialerHandoffOnce(dialTarget);
      dialerStatus = dialerResult?.status;
      if (dialerResult?.opened) callState = 'DIALER_OPENED';
    } else {
      const callOutcome = await executePrimaryCallOnce(dialTarget, incidentId, true);
      callState = callOutcome.callState as typeof callState;
      dialerResult = callOutcome.dialerResult;
      dialerStatus = dialerResult?.status;
    }

    // Bug 03: Keep SOS silent — no unwanted TTS voice notifications after SOS dispatch.

    setLastOutcome({
      sent: smsTargets.length,
      failed: smsTargets.length === 0 ? 1 : 0,
      incidentId,
      dialerStatus,
      callState,
      dialerTarget: dialerResult?.target || dialTarget,
      dialerWarning: targetValidation.warning,
      smsStatus,
      smsState,
      smsMode,
      recipientResults,
      smsComposerUrl,
      primaryContactName: primaryContact?.name ?? 'Emergency Contact',
      primaryContactPhone: primaryContact?.phone ?? dialTarget,
      smsRecordId,
      error: smsTargets.length === 0 ? 'no_contacts' : null,
      message: msg,
    });

    const sosEvent = addSosEvent({
      triggerMethod,
      status:
        smsTargets.length === 0 && !dialerResult?.opened
          ? 'failed'
          : 'dispatched',
      locationUrl: alertLocUrl,
      gpsStatus,
      primaryContactPhone: dialTarget,
      recipientCount: personal.length,
      smsStatus,
      smsRecordId,
      serverSynced: false,
    });

    // Bug 10: unified alert history — SOS event with accurate handoff status
    useAlertHistoryStore.getState().logAlert({
      type: 'sos_triggered',
      title: 'SOS Triggered',
      description:
        smsStatus === 'failed'
          ? 'SOS dispatch failed: no personal SMS contacts configured.'
          : `SOS dispatched to ${personal.length} contact(s). SMS composer ${smsStatus === 'handoff_opened' ? 'opened' : 'prepared (no confirmation of delivery)'}.`,
      relatedId: incidentId,
      location: resolvedLoc
        ? {
            latitude: resolvedLoc.latitude,
            longitude: resolvedLoc.longitude,
            locationUrl: alertLocUrl,
          }
        : null,
      // Composer handoff is NOT proof of delivery — never report 'confirmed' here.
      deliveryStatus:
        smsStatus === 'failed' ? 'failed' : smsStatus === 'handoff_opened' ? 'handoff_started' : 'pending',
      contactsSummary:
        personal.length > 0
          ? personal.map((c) => `${c.name} (${maskPhone(c.phone)})`).join(', ')
          : null,
      dedupeKey: `sos_event_${incidentId}`,
      language: (i18n.language as Language) || 'en',
    });

    const userId = womenSafetyUser?.userId ?? 'guest_user';
    // Channel A: Non-blocking in-app emergency alert + SSE popup + push to eligible nearby/connected Surakshak users
    void useRadarStore.getState().broadcastSosToNearbyUsers({
      userId,
      senderName: womenSafetyUser?.name || 'SURAKSHAK User',
      sosEventId: incidentId,
      language: (i18n.language as Language) || 'en',
      locationUrl: locUrl,
      locationStatus: resolvedLocationStatus,
      latitude: resolvedLoc?.latitude ?? null,
      longitude: resolvedLoc?.longitude ?? null,
      accuracy: resolvedLoc?.accuracy ?? null,
      locationTimestamp: resolvedLoc?.timestamp ?? null,
      batteryPercent: telemetry.batteryPercent,
      isCharging: telemetry.isCharging,
    });

    if (typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      void fetch('/api/sos/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userId,
        },
        body: JSON.stringify(sosEvent),
      })
        .then((res) => {
          if (res.ok) {
            updateSosEvent(sosEvent.id, { serverSynced: true });
          }
        })
        .catch(() => {
          // Offline or server unavailable; event remains saved locally
        });
    }

    setSosSending(false);
    resetSos();
    startCooldown();
  }, [
    addSosEvent,
    contacts,
    currentLocation,
    customSosTemplate,
    executeDialerHandoffOnce,
    executePrimaryCallOnce,
    gpsStatus,
    i18n.language,
    logSmsAlert,
    markIncidentDispatched,
    resetSos,
    setLastOutcome,
    setSosSending,
    startCooldown,
    updateSosEvent,
    womenSafetyUser?.name,
    womenSafetyUser?.userId,
  ]);

  const handleCancelSos = useCallback(() => {
    const method = useSOSStore.getState().triggerMethod ?? 'button';
    void useRadarStore
      .getState()
      .endActiveSosBroadcast(womenSafetyUser?.userId ?? 'guest_user', 'cancelled');
    const locUrl = currentLocation
      ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
      : 'GPS location unavailable';
    addSosEvent({
      triggerMethod: method,
      status: 'cancelled',
      locationUrl: locUrl,
      gpsStatus,
      recipientCount: 0,
      smsStatus: 'unknown',
      serverSynced: false,
    });
    useAlertHistoryStore.getState().logAlert({
      type: 'sos_cancelled',
      title: 'SOS Cancelled',
      description: 'The SOS countdown was cancelled before dispatch.',
      relatedId: useSOSStore.getState().machine.incidentId ?? null,
      location: currentLocation
        ? { latitude: currentLocation.latitude, longitude: currentLocation.longitude, locationUrl: locUrl }
        : null,
      deliveryStatus: 'pending',
      dedupeKey: null,
      language: 'en',
    });
    sosAudioSuppressor.deactivate();
    resetSos();
  }, [addSosEvent, currentLocation, gpsStatus, resetSos]);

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

  const triggerSosWithGuard = useCallback(
    (method: 'button' | 'long_press') => {
      setTapCount(0);
      const started = setSosActive(true, method);
      if (started) {
        sosAudioSuppressor.activate(useSOSStore.getState().machine.incidentId ?? null);
        sirenService.stopRingtone();
        setFakeCallModalOpen(false);
        setFakeCallActive(false);
      }
      if (!started) {
        setLastOutcome({
          sent: 0,
          failed: 0,
          error: 'duplicate_blocked',
        });
      }
    },
    [setLastOutcome, setSosActive],
  );

  const handleSosTap = (): void => {
    const res = registerTriggerTap('button');
    if (tapResetTimerRef.current !== null) {
      window.clearTimeout(tapResetTimerRef.current);
    }
    if (res.activated) {
      setTapCount(0);
      return;
    }
    if (!res.accepted) {
      if (res.reason === 'cooldown_active' || res.reason === 'already_active') {
        setLastOutcome({ sent: 0, failed: 0, error: 'duplicate_blocked' });
      }
      return;
    }
    setTapCount(res.count);
    tapResetTimerRef.current = window.setTimeout(() => {
      setTapCount(0);
      resetTriggerCount();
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

  const handleScheduleFakeCall = (
    callerName: string,
    callerNumber: string,
    delaySeconds: number,
  ): void => {
    setFakeCallCaller(callerName);
    setFakeCallNumber(callerNumber);
    if (fakeCallTimeoutRef.current !== null) {
      window.clearTimeout(fakeCallTimeoutRef.current);
    }
    if (delaySeconds <= 0) {
      if (sosAudioSuppressor.isSuppressed()) return;
      setFakeCallActive(true);
      sirenService.startRingtone(useSafetySettingsStore.getState().fakeCallRingtoneVolume);
      return;
    }
    fakeCallTimeoutRef.current = window.setTimeout(() => {
      if (sosAudioSuppressor.isSuppressed()) return;
      setFakeCallActive(true);
      sirenService.startRingtone(useSafetySettingsStore.getState().fakeCallRingtoneVolume);
    }, delaySeconds * 1000);
  };

  const handleEndFakeCall = (): void => {
    sirenService.stopRingtone();
    setFakeCallActive(false);
  };

  // Show calculator disguise if manually opened or armed & locked
  if (route === 'calculator' || (isDisguiseEnabled && !isDisguiseUnlocked)) {
    const canBackOut = !isDisguiseEnabled || isDisguiseUnlocked;
    return (
      <div className="min-h-screen bg-off-white px-4 py-8 dark:bg-near-black">
        <CalculatorDisguiseScreen
          onUnlocked={() => (route === 'calculator' ? goBack() : navigateTo('home'))}
          onBack={canBackOut ? goBack : undefined}
        />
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
            onSosInstant={() => triggerSosWithGuard('button')}
            onSosLongPress={() => triggerSosWithGuard('long_press')}
            onRetryLastSos={dispatchSOS}
            onOpenFakeCall={() => setFakeCallModalOpen(true)}
            onToggleSiren={handleToggleSiren}
            onNavigate={navigateTo}
            onOpenDisguise={() => navigateTo('calculator')}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
        {route === 'map' && <MapScreen onOpenRadar={() => navigateTo('radar')} />}
        {route === 'nearby-help' && (
          <MapScreen defaultOpenHelp onOpenRadar={() => navigateTo('radar')} />
        )}
        {route === 'radar' && <RadarScreen onBack={goBack} />}
        {route === 'community' && <CommunityScreen />}
        {route === 'info' && <InfoHubScreen />}
        {route === 'profile' && (
          <ProfileScreen onNavigate={navigateTo} onOpenAuth={() => setAuthModalOpen(true)} />
        )}
        {route === 'emergency-contacts' && (
          <EmergencyContactsScreen onBack={goBack} />
        )}
        {route === 'live-location' && <LiveLocationScreen onBack={goBack} />}
        {route === 'safe-journey' && <SafeJourneyScreen onBack={goBack} />}
        {route === 'safe-checkin' && <SafeCheckinScreen onBack={goBack} />}
        {(route === 'silent-recording' || route === 'my-recordings') && (
          <SilentRecordingScreen onBack={goBack} />
        )}
        {route === 'incident-report' && <IncidentReportScreen onBack={goBack} />}
        {route === 'sms-alert-history' && (
          <SmsAlertHistoryScreen onBack={goBack} />
        )}
        {route === 'settings' && (
          <SafetySettingsScreen
            onBack={goBack}
            onNavigate={navigateTo}
            onOpenDisguise={() => navigateTo('calculator')}
          />
        )}
        {route === 'diagnostics' && <DiagnosticsScreen onBack={goBack} />}
        {route === 'cloud-sync' && <CloudSyncScreen onBack={goBack} />}
        {route === 'download' && <DownloadScreen onBack={goBack} />}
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
                  onClick={() => navigateTo(tab.key)}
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

      {/* Global Overlays & Central Automation Notifications */}
      <AutomationPopupStack
        onAction={(notif, actionKind) => {
          dismissAutomationNotification(notif.id);
          if (notif.type === 'unsafe_zone_warning' && actionKind === 'primary') {
            navigateTo('map');
          } else if (notif.type === 'five_min_stop_alert') {
            if (actionKind === 'primary') {
              respondToCheckIn('safe');
              voiceNotificationService.announceEvent('journey_user_safe', {
                dedupeKey: `checkin_safe_${Math.floor(Date.now() / 15_000)}`,
                category: 'safeJourney',
                priority: 'normal',
              });
            } else {
              respondToCheckIn('help');
              triggerCheckInEscalation('help_requested');
            }
          }
        }}
      />

      <SOSCountdownOverlay onCancel={handleCancelSos} onSendNow={dispatchSOS} />

      <EmergencyAlertPopup
        alert={
          incomingSosAlerts.find(
            (a) => a.status === 'active' && !dismissedSosEventIds.includes(a.id),
          ) ?? null
        }
        acknowledgedByMe={Boolean(
          (() => {
            const first = incomingSosAlerts.find(
              (a) => a.status === 'active' && !dismissedSosEventIds.includes(a.id),
            );
            return first && acknowledgedSosEventIds.includes(first.id);
          })(),
        )}
        onViewLocation={(alert) => {
          if (alert.latitude !== null && alert.longitude !== null) {
            window.open(
              `https://maps.google.com/?q=${alert.latitude},${alert.longitude}`,
              '_blank',
              'noopener,noreferrer',
            );
          }
          navigateTo('map');
        }}
        onSendMessage={() => navigateTo('radar')}
        onAcknowledge={(alert) => {
          void useRadarStore
            .getState()
            .acknowledgeIncomingSos(
              womenSafetyUser?.userId ?? 'guest_user',
              alert.id,
              womenSafetyUser?.name || 'Surakshak Helper',
            );
        }}
        onDismiss={(sosEventId) => useRadarStore.getState().dismissIncomingSos(sosEventId)}
      />

      <CheckInReminderModal
        onSafe={() => {
          respondToCheckIn('safe');
          voiceNotificationService.announceEvent('journey_user_safe', {
            dedupeKey: `checkin_safe_${Math.floor(Date.now() / 15_000)}`,
            category: 'safeJourney',
            priority: 'normal',
          });
        }}
        onHelp={() => {
          respondToCheckIn('help');
          triggerCheckInEscalation('help_requested');
        }}
        onCancel={() => respondToCheckIn('cancel')}
      />

      <FakeCallScheduler
        visible={fakeCallModalOpen}
        onSchedule={handleScheduleFakeCall}
        onClose={() => setFakeCallModalOpen(false)}
      />

      <IncomingCallOverlay
        visible={fakeCallActive}
        callerName={fakeCallCaller}
        callerNumber={fakeCallNumber}
        onAnswer={() => sirenService.stopRingtone()}
        onDecline={handleEndFakeCall}
      />

      {authModalOpen && <AuthModal onClose={() => setAuthModalOpen(false)} />}
    </div>
  );
}
