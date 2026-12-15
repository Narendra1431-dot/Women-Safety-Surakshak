import { create } from 'zustand';
import { APP_CONFIG, EVIDENCE_RECORDING_HISTORY_LIMIT, SMS_HISTORY_LIMIT } from '@/constants/config';
import { STORAGE_KEYS } from '@/constants/storage';
import {
  INITIAL_COMMUNITY_POSTS,
  INITIAL_UNSAFE_AREAS,
} from '@/services/data.service';
import type { CommunityPost, CreatePostInput } from '@/types/community.types';
import {
  evaluateStationaryState,
  INITIAL_STATIONARY_STATE,
  type StationaryTrackerState,
} from '@/services/checkin/checkin.engine';
import type { MotionReading } from '@/services/motion/walking.detector';
import type {
  CheckInEscalationAttempt,
  CheckInReminderRecord,
  CheckInSessionConfig,
  CheckInState,
  EscalationDeliveryStatus,
  EvidenceRecordingRecord,
  IncidentAttachment,
  IncidentSeverity,
  SafetyStatus,
  SMSAlertRecord,
  SMSAlertType,
  SMSDeliveryStatus,
  VoiceTranscription,
} from '@/types/emergency.types';
import type {
  IncidentReport,
  IncidentStatus,
  LocationData,
  UnsafeArea,
  UnsafeAreaCategory,
} from '@/types/location.types';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

interface SafetyStore {
  smsHistory: SMSAlertRecord[];
  recordings: EvidenceRecordingRecord[];
  communityPosts: CommunityPost[];
  unsafeAreas: UnsafeArea[];
  incidentReports: IncidentReport[];

  // Preferences
  shakeEnabled: boolean;
  lowBatteryEnabled: boolean;
  followDetectionEnabled: boolean;
  notifyArrivalSms: boolean;
  customSosTemplate: string;

  // Safe Check-In
  checkInActive: boolean;
  checkInState: CheckInState;
  checkInSessionId: string | null;
  checkInIntervalMinutes: number;
  nextCheckInAt: number | null;
  checkInMissedCount: number;
  checkInContactIds: string[];
  checkInConfig: CheckInSessionConfig;
  checkInReminders: CheckInReminderRecord[];
  checkInEscalations: CheckInEscalationAttempt[];
  stationaryState: StationaryTrackerState;
  stationaryAlertCount: number;
  lastGpsRejectionReason: string | null;
  lastEscalationAt: number | null;
  activeReminderId: string | null;
  nextRepeatReminderAt: number | null;
  motionMonitoringEnabled: boolean;
  latestMotion: MotionReading | null;

  // Actions
  logSmsAlert: (
    type: SMSAlertType,
    contactsSent: string[],
    contactsFailed: string[],
    locationUrl: string,
    messagePreview?: string,
    options?: {
      status?: SMSDeliveryStatus;
      recipientPhones?: string[];
      failureReason?: string;
    },
  ) => SMSAlertRecord;
  updateSmsAlertStatus: (
    id: string,
    status: SMSDeliveryStatus,
    failureReason?: string,
    incrementRetry?: boolean,
  ) => void;
  clearSmsHistory: () => void;

  addRecording: (
    rec: Omit<EvidenceRecordingRecord, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
  ) => EvidenceRecordingRecord;
  updateRecordingMetadata: (id: string, patch: Partial<EvidenceRecordingRecord>) => void;
  toggleRecordingProtection: (id: string) => void;
  deleteRecording: (id: string, force?: boolean) => { deleted: boolean; reason?: string };

  createCommunityPost: (
    authorId: string,
    authorName: string,
    input: CreatePostInput,
  ) => CommunityPost;
  reportCommunityPost: (postId: string) => void;

  reportUnsafeArea: (area: {
    reportedBy: string;
    latitude: number;
    longitude: number;
    title: string;
    description: string;
    category: UnsafeAreaCategory;
  }) => UnsafeArea;
  voteUnsafeArea: (areaId: string, voterId: string, direction: 'up' | 'down') => void;

  submitIncidentReport: (
    report: Omit<IncidentReport, 'id' | 'createdAt' | 'incidentCode' | 'updatedAt'>,
  ) => IncidentReport;
  updateIncidentReport: (
    id: string,
    userId: string,
    patch: Partial<
      Pick<
        IncidentReport,
        | 'title'
        | 'description'
        | 'category'
        | 'incidentAt'
        | 'isAnonymous'
        | 'status'
        | 'uploadProgress'
        | 'syncError'
        | 'severity'
        | 'safetyStatus'
        | 'emergencyContactName'
        | 'emergencyContactPhone'
        | 'quickReport'
        | 'address'
        | 'communityPostId'
      >
    >,
  ) => boolean;
  deleteIncidentReport: (id: string, userId: string) => boolean;
  setIncidentStatus: (
    id: string,
    status: IncidentStatus,
    uploadProgress?: number,
    syncError?: string | null,
  ) => void;
  syncPendingIncidents: (userId: string) => Promise<{ synced: number; failed: number }>;
  addIncidentAttachment: (reportId: string, userId: string, attachment: IncidentAttachment) => boolean;
  removeIncidentAttachment: (reportId: string, userId: string, attachmentId: string) => boolean;
  updateIncidentAttachment: (reportId: string, userId: string, attachmentId: string, patch: Partial<IncidentAttachment>) => boolean;
  addVoiceTranscription: (reportId: string, userId: string, transcription: VoiceTranscription) => boolean;
  updateVoiceTranscription: (reportId: string, userId: string, transcriptionId: string, patch: Partial<VoiceTranscription>) => boolean;

  setPreference: (
    key:
      | 'shakeEnabled'
      | 'lowBatteryEnabled'
      | 'followDetectionEnabled'
      | 'notifyArrivalSms',
    value: boolean,
  ) => void;
  setCustomSosTemplate: (template: string) => void;

  startSafeCheckIn: (
    intervalMinutes: number,
    contactIds: string[],
    configPatch?: Partial<CheckInSessionConfig>,
  ) => string;
  completeSafeCheckIn: () => void;
  stopSafeCheckIn: () => void;
  recordMissedCheckIn: () => number;
  updateCheckInConfig: (patch: Partial<CheckInSessionConfig>) => void;
  processCheckInLocationFix: (fix: LocationData | null | undefined, nowMs?: number) => {
    stationaryTriggered: boolean;
    rejectionReason: string | null;
  };
  tickStationaryElapsed: (nowMs?: number) => boolean;
  resetStationaryAlertCount: () => void;
  triggerCheckInReminder: (
    reason: CheckInReminderRecord['reason'],
    nowMs?: number,
  ) => CheckInReminderRecord | null;
  respondToCheckIn: (response: 'safe' | 'help' | 'cancel', nowMs?: number) => void;
  setCheckInState: (state: CheckInState) => void;
  recordCheckInEscalation: (
    attempt: Omit<CheckInEscalationAttempt, 'id' | 'timestamp'>,
  ) => CheckInEscalationAttempt;
  updateCheckInEscalation: (
    id: string,
    patch: Partial<Pick<CheckInEscalationAttempt, 'status' | 'error' | 'serverSynced' | 'smsComposerUrl'>>,
  ) => void;
  clearCheckInHistory: () => void;
  setMotionMonitoringEnabled: (enabled: boolean) => void;
  reportMotionReading: (reading: MotionReading) => void;
}

interface PersistedCheckInSnapshot {
  checkInActive?: boolean;
  checkInState?: CheckInState;
  checkInSessionId?: string | null;
  checkInIntervalMinutes?: number;
  nextCheckInAt?: number | null;
  checkInMissedCount?: number;
  checkInContactIds?: string[];
  checkInConfig?: CheckInSessionConfig;
  stationaryState?: StationaryTrackerState;
  stationaryAlertCount?: number;
  activeReminderId?: string | null;
  nextRepeatReminderAt?: number | null;
}

const persistedCheckIn = readJson<PersistedCheckInSnapshot>(
  STORAGE_KEYS.CHECKIN_SESSION_STATE,
  {},
);

const DEFAULT_CHECKIN_CONFIG: CheckInSessionConfig = {
  intervalMinutes: 30,
  stationaryDetectionEnabled: true,
  stationaryThresholdMs: APP_CONFIG.CHECKIN_STATIONARY_THRESHOLD_MS,
  reminderRepeatSeconds: APP_CONFIG.CHECKIN_REMINDER_REPEAT_SECONDS,
  maxMissedReminders: APP_CONFIG.SAFE_CHECKIN_MISSED_COUNT_BEFORE_ALERT,
  autoEscalateConsent: false,
  consentAcceptedAt: null,
  locationSharingEnabled: true,
};

function persistCheckInSnapshot(state: {
  checkInActive: boolean;
  checkInState: CheckInState;
  checkInSessionId: string | null;
  checkInIntervalMinutes: number;
  nextCheckInAt: number | null;
  checkInMissedCount: number;
  checkInContactIds: string[];
  checkInConfig: CheckInSessionConfig;
  stationaryState: StationaryTrackerState;
  stationaryAlertCount: number;
  activeReminderId: string | null;
  nextRepeatReminderAt: number | null;
}): void {
  writeJson(STORAGE_KEYS.CHECKIN_SESSION_STATE, {
    checkInActive: state.checkInActive,
    checkInState: state.checkInState,
    checkInSessionId: state.checkInSessionId,
    checkInIntervalMinutes: state.checkInIntervalMinutes,
    nextCheckInAt: state.nextCheckInAt,
    checkInMissedCount: state.checkInMissedCount,
    checkInContactIds: state.checkInContactIds,
    checkInConfig: state.checkInConfig,
    stationaryState: state.stationaryState,
    stationaryAlertCount: state.stationaryAlertCount,
    activeReminderId: state.activeReminderId,
    nextRepeatReminderAt: state.nextRepeatReminderAt,
  });
}

export const useSafetyStore = create<SafetyStore>((set, get) => ({
  smsHistory: readJson<SMSAlertRecord[]>(STORAGE_KEYS.SMS_HISTORY, []),
  recordings: readJson<EvidenceRecordingRecord[]>(STORAGE_KEYS.EVIDENCE_RECORDING_HISTORY, []),
  communityPosts: readJson<CommunityPost[]>(
    STORAGE_KEYS.COMMUNITY_POSTS_CACHE,
    INITIAL_COMMUNITY_POSTS,
  ),
  unsafeAreas: readJson<UnsafeArea[]>(STORAGE_KEYS.UNSAFE_AREAS_CACHE, INITIAL_UNSAFE_AREAS),
  incidentReports: readJson<IncidentReport[]>(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, []),

  shakeEnabled:
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem(STORAGE_KEYS.SHAKE_ENABLED)
      : null) !== 'false',
  lowBatteryEnabled:
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem(STORAGE_KEYS.LOW_BATTERY_ENABLED)
      : null) !== 'false',
  followDetectionEnabled:
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem(STORAGE_KEYS.FOLLOW_DETECTION_ENABLED)
      : null) !== 'false',
  notifyArrivalSms:
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem(STORAGE_KEYS.NOTIFY_ARRIVAL_SMS)
      : null) !== 'false',
  customSosTemplate:
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem(STORAGE_KEYS.CUSTOM_SOS_MESSAGE_TEMPLATE)
      : null) ?? '',

  checkInActive: persistedCheckIn.checkInActive ?? false,
  checkInState: persistedCheckIn.checkInState ?? 'idle',
  checkInSessionId: persistedCheckIn.checkInSessionId ?? null,
  checkInIntervalMinutes: persistedCheckIn.checkInIntervalMinutes ?? 30,
  nextCheckInAt: persistedCheckIn.nextCheckInAt ?? null,
  checkInMissedCount: persistedCheckIn.checkInMissedCount ?? 0,
  checkInContactIds: persistedCheckIn.checkInContactIds ?? [],
  checkInConfig: persistedCheckIn.checkInConfig
    ? { ...DEFAULT_CHECKIN_CONFIG, ...persistedCheckIn.checkInConfig }
    : DEFAULT_CHECKIN_CONFIG,
  checkInReminders: [],
  checkInEscalations: readJson<CheckInEscalationAttempt[]>(
    STORAGE_KEYS.CHECKIN_ESCALATION_HISTORY,
    [],
  ),
  stationaryState: persistedCheckIn.stationaryState ?? INITIAL_STATIONARY_STATE,
  stationaryAlertCount: persistedCheckIn.stationaryAlertCount ?? 0,
  lastGpsRejectionReason: null,
  lastEscalationAt: null,
  activeReminderId: persistedCheckIn.activeReminderId ?? null,
  nextRepeatReminderAt: persistedCheckIn.nextRepeatReminderAt ?? null,
  motionMonitoringEnabled: false,
  latestMotion: null,

  logSmsAlert: (type, contactsSent, contactsFailed, locationUrl, messagePreview, options) => {
    const record: SMSAlertRecord = {
      id: `sms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      contactsSent,
      contactsFailed,
      recipientPhones: options?.recipientPhones,
      type,
      status: options?.status ?? 'draft_requested',
      failureReason: options?.failureReason,
      retryCount: 0,
      locationUrl,
      messagePreview,
    };
    const next = [record, ...get().smsHistory].slice(0, SMS_HISTORY_LIMIT);
    writeJson(STORAGE_KEYS.SMS_HISTORY, next);
    set({ smsHistory: next });
    return record;
  },

  updateSmsAlertStatus: (id, status, failureReason, incrementRetry = false) => {
    const next = get().smsHistory.map((item) =>
      item.id === id
        ? {
            ...item,
            status,
            failureReason: failureReason ?? item.failureReason,
            retryCount: incrementRetry ? (item.retryCount ?? 0) + 1 : item.retryCount,
          }
        : item,
    );
    writeJson(STORAGE_KEYS.SMS_HISTORY, next);
    set({ smsHistory: next });
  },

  clearSmsHistory: () => {
    writeJson(STORAGE_KEYS.SMS_HISTORY, []);
    set({ smsHistory: [] });
  },

  addRecording: (rec) => {
    const item: EvidenceRecordingRecord = {
      ...rec,
      id: rec.id ?? `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: rec.createdAt ?? Date.now(),
      uploadStatus: rec.uploadStatus ?? 'local_only',
      protectionStatus: rec.protectionStatus ?? 'standard',
      consentStatus: rec.consentStatus ?? 'granted',
    };
    const next = [item, ...get().recordings].slice(0, EVIDENCE_RECORDING_HISTORY_LIMIT);
    const persistable = next.map((r) =>
      r.audioUrl?.startsWith('blob:') ? { ...r, audioUrl: undefined } : r,
    );
    writeJson(STORAGE_KEYS.EVIDENCE_RECORDING_HISTORY, persistable);
    set({ recordings: next });
    return item;
  },

  updateRecordingMetadata: (id, patch) => {
    const next = get().recordings.map((r) => (r.id === id ? { ...r, ...patch } : r));
    const persistable = next.map((r) =>
      r.audioUrl?.startsWith('blob:') ? { ...r, audioUrl: undefined } : r,
    );
    writeJson(STORAGE_KEYS.EVIDENCE_RECORDING_HISTORY, persistable);
    set({ recordings: next });
  },

  toggleRecordingProtection: (id) => {
    const next = get().recordings.map((r) =>
      r.id === id
        ? {
            ...r,
            protectionStatus: (r.protectionStatus === 'protected_evidence'
              ? 'standard'
              : 'protected_evidence') as EvidenceRecordingRecord['protectionStatus'],
          }
        : r,
    );
    const persistable = next.map((r) =>
      r.audioUrl?.startsWith('blob:') ? { ...r, audioUrl: undefined } : r,
    );
    writeJson(STORAGE_KEYS.EVIDENCE_RECORDING_HISTORY, persistable);
    set({ recordings: next });
  },

  deleteRecording: (id, force = false) => {
    const target = get().recordings.find((r) => r.id === id);
    if (!target) return { deleted: false, reason: 'not_found' };
    if (target.protectionStatus === 'protected_evidence' && !force) {
      return { deleted: false, reason: 'protected_evidence' };
    }
    const next = get().recordings.filter((r) => r.id !== id);
    const persistable = next.map((r) =>
      r.audioUrl?.startsWith('blob:') ? { ...r, audioUrl: undefined } : r,
    );
    writeJson(STORAGE_KEYS.EVIDENCE_RECORDING_HISTORY, persistable);
    set({ recordings: next });
    return { deleted: true };
  },

  createCommunityPost: (authorId, authorName, input) => {
    const post: CommunityPost = {
      id: `post_${Date.now()}`,
      authorId,
      authorName: input.isAnonymous ? 'Anonymous' : authorName,
      authorPhotoUrl: '',
      content: input.content.trim(),
      type: input.type,
      isAnonymous: input.isAnonymous,
      locationUrl: input.locationUrl ?? null,
      imageUrl: input.imageUrl ?? null,
      city: input.city,
      state: input.state,
      reportCount: 0,
      isHidden: false,
      createdAt: Date.now(),
    };
    const next = [post, ...get().communityPosts];
    writeJson(STORAGE_KEYS.COMMUNITY_POSTS_CACHE, next);
    set({ communityPosts: next });
    return post;
  },

  reportCommunityPost: (postId) => {
    const next = get().communityPosts.map((post) => {
      if (post.id !== postId) return post;
      const reportCount = post.reportCount + 1;
      return {
        ...post,
        reportCount,
        isHidden: reportCount >= APP_CONFIG.COMMUNITY_REPORT_HIDE_THRESHOLD,
      };
    });
    writeJson(STORAGE_KEYS.COMMUNITY_POSTS_CACHE, next);
    set({ communityPosts: next });
  },

  reportUnsafeArea: (area) => {
    const newArea: UnsafeArea = {
      id: `ua_${Date.now()}`,
      reportedBy: area.reportedBy,
      latitude: area.latitude,
      longitude: area.longitude,
      radiusMeters: APP_CONFIG.UNSAFE_AREA_DEFAULT_RADIUS_METERS,
      title: area.title.trim(),
      description: area.description.trim(),
      category: area.category,
      status: 'pending',
      pinColor: 'orange',
      upvotes: 1,
      downvotes: 0,
      voterIds: [area.reportedBy],
      createdAt: Date.now(),
    };
    const next = [newArea, ...get().unsafeAreas];
    writeJson(STORAGE_KEYS.UNSAFE_AREAS_CACHE, next);
    set({ unsafeAreas: next });
    return newArea;
  },

  voteUnsafeArea: (areaId, voterId, direction) => {
    const next = get().unsafeAreas.map((area) => {
      if (area.id !== areaId || area.voterIds.includes(voterId)) return area;
      const upvotes = direction === 'up' ? area.upvotes + 1 : area.upvotes;
      const downvotes = direction === 'down' ? area.downvotes + 1 : area.downvotes;
      return {
        ...area,
        upvotes,
        downvotes,
        pinColor: upvotes >= 3 ? ('red' as const) : area.pinColor,
        status: upvotes >= 3 ? ('approved' as const) : area.status,
        voterIds: [...area.voterIds, voterId],
      };
    });
    writeJson(STORAGE_KEYS.UNSAFE_AREAS_CACHE, next);
    set({ unsafeAreas: next });
  },

  submitIncidentReport: (report) => {
    const now = Date.now();
    const dateStamp = new Date(now).toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const created: IncidentReport = {
      ...report,
      id: `inc_${now}_${suffix.toLowerCase()}`,
      incidentCode: `SRK-INC-${dateStamp}-${suffix}`,
      status: report.status ?? (isOffline ? 'queued_offline' : 'submitted'),
      incidentAt: report.incidentAt ?? now,
      createdAt: now,
      updatedAt: now,
      photos: report.photos ?? [],
      attachments: report.attachments ?? [],
      voiceTranscriptions: report.voiceTranscriptions ?? [],
      severity: report.severity ?? 'medium',
      safetyStatus: report.safetyStatus ?? 'unknown',
      uploadProgress: report.uploadProgress ?? (isOffline ? 0 : 100),
      syncError: null,
    };
    const next = [created, ...get().incidentReports];
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
    return created;
  },

  updateIncidentReport: (id, userId, patch) => {
    const target = get().incidentReports.find((r) => r.id === id);
    if (!target || target.reportedBy !== userId) {
      return false;
    }
    const next = get().incidentReports.map((r) =>
      r.id === id
        ? {
            ...r,
            ...patch,
            updatedAt: Date.now(),
          }
        : r,
    );
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
    return true;
  },

  deleteIncidentReport: (id, userId) => {
    const target = get().incidentReports.find((r) => r.id === id);
    if (!target || target.reportedBy !== userId) {
      return false;
    }
    const next = get().incidentReports.filter((r) => r.id !== id);
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
    return true;
  },

  setIncidentStatus: (id, status, uploadProgress, syncError = null) => {
    const next = get().incidentReports.map((r) =>
      r.id === id
        ? {
            ...r,
            status,
            uploadProgress: uploadProgress ?? r.uploadProgress,
            syncError,
            updatedAt: Date.now(),
          }
        : r,
    );
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
  },

  syncPendingIncidents: async (userId) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { synced: 0, failed: 0 };
    }
    const pending = get().incidentReports.filter(
      (r) => r.reportedBy === userId && (r.status === 'queued_offline' || r.status === 'submitted'),
    );
    let synced = 0;
    let failed = 0;
    for (const report of pending) {
      try {
        get().setIncidentStatus(report.id, report.status ?? 'submitted', 50, null);
        const res = await fetch('/api/incidents', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': userId,
          },
          body: JSON.stringify(report),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        get().setIncidentStatus(report.id, 'synced', 100, null);
        synced += 1;
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Network error';
        get().setIncidentStatus(report.id, 'queued_offline', 0, reason);
        failed += 1;
      }
    }
    return { synced, failed };
  },

  addIncidentAttachment: (reportId, userId, attachment) => {
    const target = get().incidentReports.find((r) => r.id === reportId);
    if (!target || target.reportedBy !== userId) {
      return false;
    }
    const next = get().incidentReports.map((r) =>
      r.id === reportId
        ? {
            ...r,
            attachments: [...(r.attachments ?? []), attachment],
            updatedAt: Date.now(),
          }
        : r,
    );
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
    return true;
  },

  removeIncidentAttachment: (reportId, userId, attachmentId) => {
    const target = get().incidentReports.find((r) => r.id === reportId);
    if (!target || target.reportedBy !== userId) {
      return false;
    }
    const next = get().incidentReports.map((r) =>
      r.id === reportId
        ? {
            ...r,
            attachments: (r.attachments ?? []).filter((a) => a.id !== attachmentId),
            updatedAt: Date.now(),
          }
        : r,
    );
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
    return true;
  },

  updateIncidentAttachment: (reportId, userId, attachmentId, patch) => {
    const target = get().incidentReports.find((r) => r.id === reportId);
    if (!target || target.reportedBy !== userId) {
      return false;
    }
    const next = get().incidentReports.map((r) =>
      r.id === reportId
        ? {
            ...r,
            attachments: (r.attachments ?? []).map((a) =>
              a.id === attachmentId ? { ...a, ...patch } : a,
            ),
            updatedAt: Date.now(),
          }
        : r,
    );
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
    return true;
  },

  addVoiceTranscription: (reportId, userId, transcription) => {
    const target = get().incidentReports.find((r) => r.id === reportId);
    if (!target || target.reportedBy !== userId) {
      return false;
    }
    const next = get().incidentReports.map((r) =>
      r.id === reportId
        ? {
            ...r,
            voiceTranscriptions: [...(r.voiceTranscriptions ?? []), transcription],
            updatedAt: Date.now(),
          }
        : r,
    );
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
    return true;
  },

  updateVoiceTranscription: (reportId, userId, transcriptionId, patch) => {
    const target = get().incidentReports.find((r) => r.id === reportId);
    if (!target || target.reportedBy !== userId) {
      return false;
    }
    const next = get().incidentReports.map((r) =>
      r.id === reportId
        ? {
            ...r,
            voiceTranscriptions: (r.voiceTranscriptions ?? []).map((t) =>
              t.id === transcriptionId ? { ...t, ...patch, updatedAt: Date.now() } : t,
            ),
            updatedAt: Date.now(),
          }
        : r,
    );
    writeJson(STORAGE_KEYS.INCIDENT_REPORTS_CACHE, next);
    set({ incidentReports: next });
    return true;
  },

  setPreference: (key, value) => {
    const map: Record<typeof key, string> = {
      shakeEnabled: STORAGE_KEYS.SHAKE_ENABLED,
      lowBatteryEnabled: STORAGE_KEYS.LOW_BATTERY_ENABLED,
      followDetectionEnabled: STORAGE_KEYS.FOLLOW_DETECTION_ENABLED,
      notifyArrivalSms: STORAGE_KEYS.NOTIFY_ARRIVAL_SMS,
    };
    try {
      localStorage.setItem(map[key], value ? 'true' : 'false');
    } catch {
      // ignore
    }
    set({ [key]: value });
  },

  setCustomSosTemplate: (customSosTemplate) => {
    try {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_SOS_MESSAGE_TEMPLATE, customSosTemplate);
    } catch {
      // ignore
    }
    set({ customSosTemplate });
  },

  startSafeCheckIn: (intervalMinutes, contactIds, configPatch) => {
    const now = Date.now();
    const sessionId = `chk_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const nextConfig: CheckInSessionConfig = {
      ...get().checkInConfig,
      ...configPatch,
      intervalMinutes,
    };
    const nextStationary: StationaryTrackerState = {
      ...INITIAL_STATIONARY_STATE,
      stationarySinceMs: now,
    };
    set({
      checkInActive: true,
      checkInState: 'monitoring',
      checkInSessionId: sessionId,
      checkInIntervalMinutes: intervalMinutes,
      nextCheckInAt: now + intervalMinutes * 60_000,
      checkInMissedCount: 0,
      checkInContactIds: contactIds,
      checkInConfig: nextConfig,
      stationaryState: nextStationary,
      lastGpsRejectionReason: null,
      activeReminderId: null,
      nextRepeatReminderAt: null,
    });
    persistCheckInSnapshot(get());
    return sessionId;
  },

  completeSafeCheckIn: () => {
    const interval = get().checkInIntervalMinutes;
    const activeId = get().activeReminderId;
    const now = Date.now();
    const active = get().checkInActive;
    set({
      checkInState: active ? 'monitoring' : 'safe',
      nextCheckInAt: now + interval * 60_000,
      checkInMissedCount: 0,
      activeReminderId: null,
      nextRepeatReminderAt: null,
      stationaryState: active
        ? { ...INITIAL_STATIONARY_STATE, stationarySinceMs: now }
        : INITIAL_STATIONARY_STATE,
      checkInReminders: activeId
        ? get().checkInReminders.map((r) =>
            r.id === activeId ? { ...r, respondedAt: now, response: 'safe' } : r,
          )
        : get().checkInReminders,
    });
    persistCheckInSnapshot(get());
  },

  stopSafeCheckIn: () => {
    set({
      checkInActive: false,
      checkInState: 'cancelled',
      checkInSessionId: null,
      nextCheckInAt: null,
      checkInMissedCount: 0,
      activeReminderId: null,
      nextRepeatReminderAt: null,
      stationaryState: INITIAL_STATIONARY_STATE,
    });
    persistCheckInSnapshot(get());
  },

  recordMissedCheckIn: () => {
    const missed = get().checkInMissedCount + 1;
    set({ checkInMissedCount: missed });
    return missed;
  },

  updateCheckInConfig: (patch) => {
    set({
      checkInConfig: {
        ...get().checkInConfig,
        ...patch,
      },
    });
  },

  processCheckInLocationFix: (fix, nowMs = Date.now()) => {
    const state = get();
    if (!state.checkInActive || !state.checkInConfig.stationaryDetectionEnabled) {
      return { stationaryTriggered: false, rejectionReason: null };
    }
    const { next, validation } = evaluateStationaryState(state.stationaryState, fix, nowMs, {
      stationaryThresholdMs: state.checkInConfig.stationaryThresholdMs,
    });
    const rejectionReason = validation.valid ? null : validation.reason;
    set({
      stationaryState: next,
      lastGpsRejectionReason: rejectionReason,
    });
    const stationaryTriggered =
      next.isStationary && state.checkInState === 'monitoring' && !state.activeReminderId;
    return { stationaryTriggered, rejectionReason };
  },

  tickStationaryElapsed: (nowMs = Date.now()) => {
    const state = get();
    if (
      !state.checkInActive ||
      !state.checkInConfig.stationaryDetectionEnabled ||
      state.checkInState !== 'monitoring' ||
      state.activeReminderId ||
      state.latestMotion?.isVehicleLikely
    ) {
      return false;
    }
    const since = state.stationaryState.stationarySinceMs;
    if (since === null) return false;
    const elapsed = Math.max(0, nowMs - since);
    const threshold = state.checkInConfig.stationaryThresholdMs;
    const reached = elapsed >= threshold;
    if (elapsed !== state.stationaryState.stationaryDurationMs || reached !== state.stationaryState.isStationary) {
      set({
        stationaryState: {
          ...state.stationaryState,
          stationaryDurationMs: elapsed,
          isStationary: reached,
        },
      });
    }
    return reached;
  },

  resetStationaryAlertCount: () => {
    set({ stationaryAlertCount: 0 });
    persistCheckInSnapshot(get());
  },

  triggerCheckInReminder: (reason, nowMs = Date.now()) => {
    const state = get();
    if (!state.checkInActive) return null;
    if (
      state.checkInState === 'escalating' ||
      state.checkInState === 'escalated' ||
      state.checkInState === 'cancelled'
    ) {
      return null;
    }
    // Prevent duplicate reminders within 10s
    if (
      state.activeReminderId &&
      reason !== 'repeat_reminder' &&
      state.checkInState === 'reminder_pending'
    ) {
      return null;
    }
    const reminder: CheckInReminderRecord = {
      id: `rem_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      triggeredAt: nowMs,
      reason,
    };
    const nextRepeat = nowMs + state.checkInConfig.reminderRepeatSeconds * 1000;
    const missedCount =
      reason === 'repeat_reminder' ? state.checkInMissedCount + 1 : state.checkInMissedCount;
    const nextStationaryCount =
      reason === 'stationary_5min' ? state.stationaryAlertCount + 1 : state.stationaryAlertCount;
    set({
      checkInState: 'reminder_pending',
      activeReminderId: reminder.id,
      nextRepeatReminderAt: nextRepeat,
      checkInMissedCount: missedCount,
      stationaryAlertCount: nextStationaryCount,
      checkInReminders: [reminder, ...state.checkInReminders].slice(0, 50),
    });
    persistCheckInSnapshot(get());
    return reminder;
  },

  respondToCheckIn: (response, nowMs = Date.now()) => {
    const state = get();
    const activeId = state.activeReminderId;
    const updatedReminders = activeId
      ? state.checkInReminders.map((r) =>
          r.id === activeId ? { ...r, respondedAt: nowMs, response } : r,
        )
      : state.checkInReminders;

    if (response === 'safe') {
      const interval = state.checkInIntervalMinutes;
      set({
        checkInState: state.checkInActive ? 'monitoring' : 'safe',
        nextCheckInAt: nowMs + interval * 60_000,
        checkInMissedCount: 0,
        activeReminderId: null,
        nextRepeatReminderAt: null,
        stationaryState: state.checkInActive
          ? { ...INITIAL_STATIONARY_STATE, stationarySinceMs: nowMs }
          : INITIAL_STATIONARY_STATE,
        checkInReminders: updatedReminders,
      });
      persistCheckInSnapshot(get());
      return;
    }

    if (response === 'help') {
      set({
        checkInState: 'help_requested',
        activeReminderId: null,
        nextRepeatReminderAt: null,
        checkInReminders: updatedReminders,
      });
      persistCheckInSnapshot(get());
      return;
    }

    // cancel / not now
    set({
      checkInActive: false,
      checkInState: 'cancelled',
      checkInSessionId: null,
      nextCheckInAt: null,
      checkInMissedCount: 0,
      activeReminderId: null,
      nextRepeatReminderAt: null,
      stationaryState: INITIAL_STATIONARY_STATE,
      checkInReminders: updatedReminders,
    });
    persistCheckInSnapshot(get());
  },

  setCheckInState: (checkInState) => set({ checkInState }),

  recordCheckInEscalation: (attempt) => {
    const created: CheckInEscalationAttempt = {
      ...attempt,
      id: `esc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    const next = [created, ...get().checkInEscalations].slice(0, 50);
    writeJson(STORAGE_KEYS.CHECKIN_ESCALATION_HISTORY, next);
    set({
      checkInEscalations: next,
      lastEscalationAt: created.timestamp,
      checkInState:
        created.status === 'failed'
          ? 'failed'
          : created.status === 'requested' || created.status === 'queued'
            ? 'escalating'
            : 'escalated',
    });
    return created;
  },

  updateCheckInEscalation: (id, patch) => {
    const next = get().checkInEscalations.map((e) => (e.id === id ? { ...e, ...patch } : e));
    writeJson(STORAGE_KEYS.CHECKIN_ESCALATION_HISTORY, next);
    set({ checkInEscalations: next });
  },

  clearCheckInHistory: () => {
    writeJson(STORAGE_KEYS.CHECKIN_ESCALATION_HISTORY, []);
    set({ checkInReminders: [], checkInEscalations: [] });
  },

  setMotionMonitoringEnabled: (motionMonitoringEnabled) => {
    set({
      motionMonitoringEnabled,
      latestMotion: motionMonitoringEnabled ? get().latestMotion : null,
    });
  },

  reportMotionReading: (reading) => {
    const state = get();
    // Integrate with Safe Check-In: confirmed walking/running resets stationary timer to prevent false stationary alerts
    if (
      state.checkInActive &&
      (reading.state === 'walking' || reading.state === 'running') &&
      reading.confidence >= 0.6 &&
      !reading.isVehicleLikely
    ) {
      set({
        latestMotion: reading,
        stationaryState: {
          ...state.stationaryState,
          stationarySinceMs: reading.timestamp,
          isStationary: false,
          stationaryDurationMs: 0,
        },
      });
      return;
    }
    set({ latestMotion: reading });
  },
}));
