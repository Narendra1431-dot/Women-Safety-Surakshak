import { create } from 'zustand';
import { APP_CONFIG } from '@/constants/config';
import { STORAGE_KEYS } from '@/constants/storage';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import {
  cancelSOSMachine,
  canExecuteDialerHandoff,
  createSOSMachineState,
  enterSOSCooldown,
  recordDialerHandoff,
  registerSOSTrigger,
  type SOSMachineState,
} from '@/services/sos/sos.machine';
import type {
  SMSDeliveryStatus,
  SOSActivationGesture,
  SOSEventRecord,
  SOSTriggerMethod,
} from '@/types/emergency.types';
import { type DialerHandoffResult, initiateDialerHandoff } from '@/utils/phone.utils';

export type SmsWorkflowState =
  | 'IDLE'
  | 'PENDING'
  | 'SENDING'
  | 'SENT'
  | 'DELIVERY_CONFIRMED'
  | 'FAILED'
  | 'PERMISSION_REQUIRED'
  | 'DEVICE_UNSUPPORTED'
  | 'USER_ACTION_REQUIRED';

export type CallWorkflowState =
  | 'IDLE'
  | 'PENDING'
  | 'INITIATING'
  | 'DIALER_OPENED'
  | 'CALL_INITIATED'
  | 'CALL_ACTIVE'
  | 'CALL_ENDED'
  | 'NO_ANSWER'
  | 'BUSY'
  | 'FAILED'
  | 'PERMISSION_REQUIRED'
  | 'DEVICE_UNSUPPORTED'
  | 'USER_ACTION_REQUIRED';

export interface SmsRecipientResult {
  phone: string;
  name: string;
  status: SmsWorkflowState;
  error?: string;
}

export interface SOSSendOutcome {
  sent: number;
  failed: number;
  incidentId?: string;
  dialerStatus?: DialerHandoffResult['status'] | 'confirmation_required';
  callState?: CallWorkflowState;
  dialerTarget?: string;
  dialerWarning?: string;
  smsStatus?: SMSDeliveryStatus;
  smsState?: SmsWorkflowState;
  smsMode?: 'direct_sms' | 'composer_fallback' | 'none';
  recipientResults?: SmsRecipientResult[];
  smsComposerUrl?: string;
  primaryContactName?: string;
  primaryContactPhone?: string;
  smsRecordId?: string;
  error?: 'failed' | 'no_contacts' | 'draft_fallback' | 'airplane_mode' | 'duplicate_blocked' | null;
  message?: string;
}

function readGesture(): SOSActivationGesture {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SOS_ACTIVATION_GESTURE);
    if (raw === 'triple_tap' || raw === 'long_press' || raw === 'instant') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'triple_tap';
}

function readSosEvents(): SOSEventRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SOS_EVENTS_HISTORY);
    if (!raw) return [];
    return JSON.parse(raw) as SOSEventRecord[];
  } catch {
    return [];
  }
}

function persistSosEvents(events: SOSEventRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SOS_EVENTS_HISTORY, JSON.stringify(events.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

interface SOSStore {
  isActive: boolean;
  countdown: number;
  isSending: boolean;
  lastOutcome: SOSSendOutcome | null;
  triggerMethod: SOSTriggerMethod | null;
  isSirenActive: boolean;
  isRecording: boolean;
  activationGesture: SOSActivationGesture;
  lastTriggeredAt: number | null;
  cooldownUntil: number | null;
  sosEvents: SOSEventRecord[];
  machine: SOSMachineState;
  dispatchedIncidentIds: string[];
  setActive: (active: boolean, method?: SOSTriggerMethod) => boolean;
  registerTriggerTap: (method?: SOSTriggerMethod) => {
    accepted: boolean;
    activated: boolean;
    count: number;
    reason: string;
  };
  executeDialerHandoffOnce: (phone: string) => Promise<DialerHandoffResult | null>;
  executePrimaryCallOnce: (
    phone: string,
    incidentId: string,
    allowDirectCall: boolean,
  ) => Promise<{ callState: CallWorkflowState; dialerResult: DialerHandoffResult | null }>;
  markIncidentDispatched: (incidentId: string) => boolean;
  updateSmsRecipientStatus: (incidentId: string, phone: string, status: SmsWorkflowState) => void;
  setCountdown: (count: number) => void;
  resetTriggerCount: () => void;
  setSending: (sending: boolean) => void;
  setLastOutcome: (outcome: SOSSendOutcome | null) => void;
  setSirenActive: (active: boolean) => void;
  setRecording: (recording: boolean) => void;
  setActivationGesture: (gesture: SOSActivationGesture) => void;
  addSosEvent: (event: Omit<SOSEventRecord, 'id' | 'timestamp'>) => SOSEventRecord;
  updateSosEvent: (id: string, patch: Partial<SOSEventRecord>) => void;
  startCooldown: () => void;
  clearCooldown: () => void;
  reset: () => void;
}

const initialState = {
  isActive: false,
  countdown: APP_CONFIG.SOS_COUNTDOWN_SECONDS,
  isSending: false,
  triggerMethod: null,
  isSirenActive: false,
  isRecording: false,
} as const;

export const useSOSStore = create<SOSStore>((set, get) => ({
  ...initialState,
  lastOutcome: null,
  activationGesture: readGesture(),
  lastTriggeredAt: null,
  cooldownUntil: null,
  sosEvents: readSosEvents(),
  machine: createSOSMachineState(),
  dispatchedIncidentIds: [],

  setActive: (active, method): boolean => {
    const now = Date.now();
    if (active) {
      const state = get();
      if (state.isActive || state.isSending) {
        return false;
      }
      if (state.cooldownUntil && now < state.cooldownUntil) {
        return false;
      }
      const incidentId =
        state.machine.incidentId ??
        `SRK-SOS-${now}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      set({
        isActive: true,
        triggerMethod: method ?? null,
        countdown: APP_CONFIG.SOS_COUNTDOWN_SECONDS,
        lastTriggeredAt: now,
        machine: {
          ...state.machine,
          phase: 'countdown',
          incidentId,
          lastTriggerAt: now,
        },
      });
      return true;
    }

    set({
      isActive: false,
      triggerMethod: null,
      countdown: initialState.countdown,
      machine: cancelSOSMachine(get().machine),
    });
    return true;
  },

  registerTriggerTap: (method = 'button') => {
    const now = Date.now();
    const state = get();
    const evalRes = registerSOSTrigger(
      { ...state.machine, cooldownUntil: state.cooldownUntil },
      now,
      { minIntervalMs: 0 },
    );
    if (!evalRes.accepted) {
      return {
        accepted: false,
        activated: false,
        count: evalRes.next.triggerCount,
        reason: evalRes.reason,
      };
    }
    if (evalRes.reason === 'activated') {
      set({
        isActive: true,
        triggerMethod: method,
        countdown: APP_CONFIG.SOS_COUNTDOWN_SECONDS,
        lastTriggeredAt: now,
        machine: evalRes.next,
      });
      return {
        accepted: true,
        activated: true,
        count: evalRes.next.triggerCount,
        reason: evalRes.reason,
      };
    }
    set({
      machine: evalRes.next,
      lastTriggeredAt: now,
    });
    return {
      accepted: true,
      activated: false,
      count: evalRes.next.triggerCount,
      reason: evalRes.reason,
    };
  },

  executeDialerHandoffOnce: async (phone) => {
    const state = get();
    if (!canExecuteDialerHandoff(state.machine)) {
      return null;
    }
    const result = await initiateDialerHandoff(phone);
    set((s) => ({
      machine: recordDialerHandoff(s.machine, result),
    }));
    return result;
  },

  executePrimaryCallOnce: async (phone, incidentId, allowDirectCall) => {
    const state = get();
    if (!canExecuteDialerHandoff(state.machine)) {
      return {
        callState: state.lastOutcome?.callState ?? 'CALL_INITIATED',
        dialerResult: null,
      };
    }

    if (allowDirectCall && isAndroidNativeApp()) {
      try {
        const res = await SurakshakNative.placeDirectCall({
          phone,
          incidentId,
          allowDialerFallback: false,
        });
        const mappedStatus: DialerHandoffResult['status'] = res.opened
          ? 'dialer_opened'
          : 'dialer_unavailable';
        const dialerResult: DialerHandoffResult = {
          opened: res.opened,
          status: mappedStatus,
          target: res.target ?? phone,
          error: res.error,
        };
        set((s) => ({
          machine: recordDialerHandoff(s.machine, dialerResult),
        }));
        const callState: CallWorkflowState =
          res.status === 'CALL_INITIATED'
            ? 'CALL_INITIATED'
            : res.status === 'DIALER_OPENED'
              ? 'DIALER_OPENED'
              : res.status === 'PERMISSION_REQUIRED'
                ? 'PERMISSION_REQUIRED'
                : res.status === 'DEVICE_UNSUPPORTED'
                  ? 'DEVICE_UNSUPPORTED'
                  : res.status === 'DEDUPLICATED'
                    ? state.lastOutcome?.callState ?? 'CALL_INITIATED'
                    : 'FAILED';
        return { callState, dialerResult };
      } catch (err) {
        const dialerResult: DialerHandoffResult = {
          opened: false,
          status: 'dialer_unavailable',
          target: phone,
          error: err instanceof Error ? err.message : 'Native call failed',
        };
        set((s) => ({
          machine: recordDialerHandoff(s.machine, dialerResult),
        }));
        return { callState: 'FAILED', dialerResult };
      }
    }

    const result = await initiateDialerHandoff(phone);
    set((s) => ({
      machine: recordDialerHandoff(s.machine, result),
    }));
    const callState: CallWorkflowState = result.opened
      ? 'DIALER_OPENED'
      : result.status === 'invalid_number'
        ? 'FAILED'
        : 'USER_ACTION_REQUIRED';
    return { callState, dialerResult: result };
  },

  markIncidentDispatched: (incidentId) => {
    const state = get();
    if (state.dispatchedIncidentIds.includes(incidentId)) {
      return false;
    }
    set({
      dispatchedIncidentIds: [...state.dispatchedIncidentIds.slice(-30), incidentId],
    });
    return true;
  },

  updateSmsRecipientStatus: (incidentId, phone, status) => {
    set((s) => {
      if (!s.lastOutcome || s.lastOutcome.incidentId !== incidentId) return s;
      const results = (s.lastOutcome.recipientResults ?? []).map((r) =>
        r.phone === phone ? { ...r, status } : r,
      );
      const anyConfirmed = results.some((r) => r.status === 'DELIVERY_CONFIRMED');
      const allSent = results.length > 0 && results.every((r) => r.status === 'SENT' || r.status === 'DELIVERY_CONFIRMED');
      const anyFailed = results.some((r) => r.status === 'FAILED');
      const nextSmsState: SmsWorkflowState = anyConfirmed
        ? 'DELIVERY_CONFIRMED'
        : allSent
          ? 'SENT'
          : anyFailed
            ? 'FAILED'
            : s.lastOutcome.smsState ?? 'SENDING';
      return {
        lastOutcome: {
          ...s.lastOutcome,
          smsState: nextSmsState,
          recipientResults: results,
        },
      };
    });
  },

  setCountdown: (countdown): void => set({ countdown }),
  resetTriggerCount: (): void =>
    set((s) => ({
      machine:
        s.machine.phase === 'counting_triggers'
          ? { ...s.machine, phase: 'idle', triggerCount: 0, firstTriggerAt: null }
          : s.machine,
    })),
  setSending: (isSending): void => set({ isSending }),
  setLastOutcome: (lastOutcome): void => set({ lastOutcome }),
  setSirenActive: (isSirenActive): void => set({ isSirenActive }),
  setRecording: (isRecording): void => set({ isRecording }),

  setActivationGesture: (activationGesture): void => {
    try {
      localStorage.setItem(STORAGE_KEYS.SOS_ACTIVATION_GESTURE, activationGesture);
    } catch {
      // ignore storage errors
    }
    set({ activationGesture });
  },

  addSosEvent: (event): SOSEventRecord => {
    const created: SOSEventRecord = {
      ...event,
      id: `sos_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    const next = [created, ...get().sosEvents].slice(0, 50);
    persistSosEvents(next);
    set({ sosEvents: next });
    return created;
  },

  updateSosEvent: (id, patch): void => {
    const next = get().sosEvents.map((e) => (e.id === id ? { ...e, ...patch } : e));
    persistSosEvents(next);
    set({ sosEvents: next });
  },

  startCooldown: (): void =>
    set((s) => ({
      cooldownUntil: Date.now() + APP_CONFIG.SOS_DUPLICATE_COOLDOWN_MS,
      machine: enterSOSCooldown(s.machine, Date.now()),
    })),

  clearCooldown: (): void =>
    set((s) => ({
      cooldownUntil: null,
      machine: { ...s.machine, cooldownUntil: null, phase: 'idle' },
    })),

  reset: (): void =>
    set({
      ...initialState,
      lastTriggeredAt: null,
      cooldownUntil: null,
      machine: createSOSMachineState(),
    }),
}));
