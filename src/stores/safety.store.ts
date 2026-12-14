import { create } from 'zustand';
import { APP_CONFIG, EVIDENCE_RECORDING_HISTORY_LIMIT, SMS_HISTORY_LIMIT } from '@/constants/config';
import { STORAGE_KEYS } from '@/constants/storage';
import {
  INITIAL_COMMUNITY_POSTS,
  INITIAL_UNSAFE_AREAS,
} from '@/services/data.service';
import type { CommunityPost, CreatePostInput } from '@/types/community.types';
import type {
  EvidenceRecordingRecord,
  SMSAlertRecord,
  SMSAlertType,
  SMSDeliveryStatus,
} from '@/types/emergency.types';
import type {
  IncidentReport,
  IncidentStatus,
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
  checkInIntervalMinutes: number;
  nextCheckInAt: number | null;
  checkInMissedCount: number;
  checkInContactIds: string[];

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

  addRecording: (rec: Omit<EvidenceRecordingRecord, 'id' | 'createdAt'>) => EvidenceRecordingRecord;
  deleteRecording: (id: string) => void;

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
        'title' | 'description' | 'category' | 'incidentAt' | 'isAnonymous' | 'status' | 'uploadProgress' | 'syncError'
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

  setPreference: (
    key:
      | 'shakeEnabled'
      | 'lowBatteryEnabled'
      | 'followDetectionEnabled'
      | 'notifyArrivalSms',
    value: boolean,
  ) => void;
  setCustomSosTemplate: (template: string) => void;

  startSafeCheckIn: (intervalMinutes: number, contactIds: string[]) => void;
  completeSafeCheckIn: () => void;
  stopSafeCheckIn: () => void;
  recordMissedCheckIn: () => number;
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

  checkInActive: false,
  checkInIntervalMinutes: 30,
  nextCheckInAt: null,
  checkInMissedCount: 0,
  checkInContactIds: [],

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
      id: `rec_${Date.now()}`,
      createdAt: Date.now(),
    };
    const next = [item, ...get().recordings].slice(0, EVIDENCE_RECORDING_HISTORY_LIMIT);
    writeJson(STORAGE_KEYS.EVIDENCE_RECORDING_HISTORY, next);
    set({ recordings: next });
    return item;
  },

  deleteRecording: (id) => {
    const next = get().recordings.filter((r) => r.id !== id);
    writeJson(STORAGE_KEYS.EVIDENCE_RECORDING_HISTORY, next);
    set({ recordings: next });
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

  startSafeCheckIn: (intervalMinutes, contactIds) => {
    set({
      checkInActive: true,
      checkInIntervalMinutes: intervalMinutes,
      nextCheckInAt: Date.now() + intervalMinutes * 60_000,
      checkInMissedCount: 0,
      checkInContactIds: contactIds,
    });
  },

  completeSafeCheckIn: () => {
    const interval = get().checkInIntervalMinutes;
    set({
      nextCheckInAt: Date.now() + interval * 60_000,
      checkInMissedCount: 0,
    });
  },

  stopSafeCheckIn: () => {
    set({
      checkInActive: false,
      nextCheckInAt: null,
      checkInMissedCount: 0,
    });
  },

  recordMissedCheckIn: () => {
    const missed = get().checkInMissedCount + 1;
    set({ checkInMissedCount: missed });
    return missed;
  },
}));
