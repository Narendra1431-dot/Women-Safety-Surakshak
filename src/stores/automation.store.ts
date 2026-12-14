import { create } from 'zustand';
import {
  type AutomationNotification,
  type AutomationNotificationType,
  isNotificationStale,
  type NotificationPriority,
  PRIORITY_WEIGHT,
} from '@/services/automation/automation.engine';
import { voiceNotificationService } from '@/services/notifications/voice-notification.service';

interface PushNotificationInput {
  dedupeKey: string;
  type: AutomationNotificationType;
  priority?: NotificationPriority;
  title: string;
  message: string;
  distanceLabel?: string;
  ttlMs?: number;
  primaryActionLabel?: string;
  secondaryActionLabel?: string;
  payload?: Record<string, unknown>;
}

export interface JourneySummaryRecord {
  id: string;
  destination: string;
  startedAt: number;
  endedAt: number;
  status: 'completed' | 'cancelled' | 'escalated';
  stopAlertsTriggered: number;
}

interface AutomationStore {
  notifications: AutomationNotification[];
  seenDedupeKeys: Record<string, number>;
  alertedUnsafeZones: Record<string, number>;
  journeyOrigin: { latitude: number; longitude: number } | null;
  journeyDestinationCoords: { latitude: number; longitude: number } | null;
  journeyStartedAt: number | null;
  journeySummaries: JourneySummaryRecord[];
  lastGpsLostAlertAt: number | null;

  pushNotification: (input: PushNotificationInput, nowMs?: number) => AutomationNotification | null;
  dismissNotification: (id: string) => void;
  pruneStaleNotifications: (nowMs?: number) => void;
  markUnsafeZoneAlerted: (areaId: string, nowMs?: number) => void;
  setJourneyEndpoints: (
    origin: { latitude: number; longitude: number } | null,
    destination: { latitude: number; longitude: number } | null,
    startedAt?: number | null,
  ) => void;
  addJourneySummary: (summary: JourneySummaryRecord) => void;
  resetAutomation: () => void;
}

export const useAutomationStore = create<AutomationStore>((set, get) => ({
  notifications: [],
  seenDedupeKeys: {},
  alertedUnsafeZones: {},
  journeyOrigin: null,
  journeyDestinationCoords: null,
  journeyStartedAt: null,
  journeySummaries: [],
  lastGpsLostAlertAt: null,

  pushNotification: (input, nowMs = Date.now()) => {
    const state = get();
    const prevSeen = state.seenDedupeKeys[input.dedupeKey];
    if (prevSeen !== undefined && nowMs - prevSeen < 60_000) {
      return null;
    }

    const activeUnstale = state.notifications.filter((n) => !isNotificationStale(n, nowMs));
    if (activeUnstale.some((n) => n.dedupeKey === input.dedupeKey)) {
      return null;
    }

    const item: AutomationNotification = {
      id: `notif_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      dedupeKey: input.dedupeKey,
      type: input.type,
      priority: input.priority ?? 'normal',
      title: input.title,
      message: input.message,
      distanceLabel: input.distanceLabel,
      timestamp: nowMs,
      expiresAt: nowMs + (input.ttlMs ?? 120_000),
      primaryActionLabel: input.primaryActionLabel,
      secondaryActionLabel: input.secondaryActionLabel,
      payload: input.payload,
    };

    const sorted = [item, ...activeUnstale]
      .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority] || b.timestamp - a.timestamp)
      .slice(0, 4);

    set({
      notifications: sorted,
      seenDedupeKeys: { ...state.seenDedupeKeys, [input.dedupeKey]: nowMs },
    });

    // Bridge accepted automation notifications to Voice Notification Service using the same dedupeKey
    if (input.type === 'unsafe_zone_warning') {
      voiceNotificationService.announceEvent('unsafe_zone_warning', {
        dedupeKey: input.dedupeKey,
        category: 'unsafeZone',
        priority: item.priority,
      });
    } else if (input.type === 'five_min_stop_alert') {
      voiceNotificationService.announceEvent('journey_stationary_alert', {
        dedupeKey: input.dedupeKey,
        category: 'safeJourney',
        priority: 'high',
      });
    } else if (input.type === 'journey_started') {
      voiceNotificationService.announceEvent('journey_started', {
        dedupeKey: input.dedupeKey,
        category: 'safeJourney',
        priority: 'normal',
      });
    } else if (input.type === 'journey_completed') {
      voiceNotificationService.announceEvent('journey_ended', {
        dedupeKey: input.dedupeKey,
        category: 'safeJourney',
        priority: 'normal',
      });
    } else if (input.type === 'sos_status') {
      voiceNotificationService.announce({
        dedupeKey: input.dedupeKey,
        category: 'emergency',
        priority: item.priority === 'critical' ? 'critical' : 'high',
        text: item.message,
      });
    }

    return item;
  },

  dismissNotification: (id) => {
    set((s) => ({
      notifications: s.notifications.filter((n) => n.id !== id),
    }));
  },

  pruneStaleNotifications: (nowMs = Date.now()) => {
    set((s) => ({
      notifications: s.notifications.filter((n) => !isNotificationStale(n, nowMs)),
    }));
  },

  markUnsafeZoneAlerted: (areaId, nowMs = Date.now()) => {
    set((s) => ({
      alertedUnsafeZones: { ...s.alertedUnsafeZones, [areaId]: nowMs },
    }));
  },

  setJourneyEndpoints: (journeyOrigin, journeyDestinationCoords, journeyStartedAt = Date.now()) => {
    set({ journeyOrigin, journeyDestinationCoords, journeyStartedAt });
  },

  addJourneySummary: (summary) => {
    set((s) => ({
      journeySummaries: [summary, ...s.journeySummaries].slice(0, 20),
    }));
  },

  resetAutomation: () => {
    set({
      notifications: [],
      seenDedupeKeys: {},
      alertedUnsafeZones: {},
      journeyOrigin: null,
      journeyDestinationCoords: null,
      journeyStartedAt: null,
      lastGpsLostAlertAt: null,
    });
  },
}));
