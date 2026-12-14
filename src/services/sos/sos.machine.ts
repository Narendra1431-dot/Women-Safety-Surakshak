import { APP_CONFIG } from '@/constants/config';
import type { DialerHandoffResult } from '@/utils/phone.utils';

export type SOSMachinePhase =
  | 'idle'
  | 'counting_triggers'
  | 'countdown'
  | 'dispatching'
  | 'active_incident'
  | 'cooldown';

export interface SOSMachineState {
  phase: SOSMachinePhase;
  incidentId: string | null;
  triggerCount: number;
  firstTriggerAt: number | null;
  lastTriggerAt: number | null;
  cooldownUntil: number | null;
  dialerHandoffIncidentId: string | null;
  lastDialerResult: DialerHandoffResult | null;
}

export function createSOSMachineState(): SOSMachineState {
  return {
    phase: 'idle',
    incidentId: null,
    triggerCount: 0,
    firstTriggerAt: null,
    lastTriggerAt: null,
    cooldownUntil: null,
    dialerHandoffIncidentId: null,
    lastDialerResult: null,
  };
}

export interface TriggerEvalResult {
  next: SOSMachineState;
  accepted: boolean;
  reason: 'counted' | 'activated' | 'duplicate_bounce' | 'cooldown_active' | 'already_active';
}

export function registerSOSTrigger(
  state: SOSMachineState,
  nowMs: number,
  options?: {
    requiredCount?: number;
    windowMs?: number;
    minIntervalMs?: number;
  },
): TriggerEvalResult {
  if (
    state.phase === 'countdown' ||
    state.phase === 'dispatching' ||
    state.phase === 'active_incident'
  ) {
    return { next: state, accepted: false, reason: 'already_active' };
  }

  if (state.cooldownUntil !== null && nowMs < state.cooldownUntil) {
    return { next: state, accepted: false, reason: 'cooldown_active' };
  }

  const minIntervalMs = options?.minIntervalMs ?? APP_CONFIG.SOS_MIN_TRIGGER_INTERVAL_MS;
  if (state.lastTriggerAt !== null && nowMs - state.lastTriggerAt < minIntervalMs) {
    return { next: state, accepted: false, reason: 'duplicate_bounce' };
  }

  const windowMs = options?.windowMs ?? APP_CONFIG.SOS_TAP_WINDOW_MS;
  const requiredCount = options?.requiredCount ?? APP_CONFIG.SOS_TAP_COUNT;

  const withinWindow =
    state.firstTriggerAt !== null && nowMs - state.firstTriggerAt <= windowMs;
  const nextCount = withinWindow ? state.triggerCount + 1 : 1;
  const firstTriggerAt = withinWindow ? state.firstTriggerAt : nowMs;

  if (nextCount >= requiredCount) {
    const incidentId = `SRK-SOS-${nowMs}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    return {
      accepted: true,
      reason: 'activated',
      next: {
        ...state,
        phase: 'countdown',
        incidentId,
        triggerCount: requiredCount,
        firstTriggerAt,
        lastTriggerAt: nowMs,
      },
    };
  }

  return {
    accepted: true,
    reason: 'counted',
    next: {
      ...state,
      phase: 'counting_triggers',
      triggerCount: nextCount,
      firstTriggerAt,
      lastTriggerAt: nowMs,
    },
  };
}

export function canExecuteDialerHandoff(state: SOSMachineState): boolean {
  if (!state.incidentId) return false;
  return state.dialerHandoffIncidentId !== state.incidentId;
}

export function recordDialerHandoff(
  state: SOSMachineState,
  result: DialerHandoffResult,
): SOSMachineState {
  return {
    ...state,
    dialerHandoffIncidentId: state.incidentId,
    lastDialerResult: result,
  };
}

export function cancelSOSMachine(state: SOSMachineState): SOSMachineState {
  return {
    ...createSOSMachineState(),
    lastDialerResult: state.lastDialerResult,
  };
}

export function enterSOSCooldown(
  state: SOSMachineState,
  nowMs: number,
  cooldownMs = APP_CONFIG.SOS_DUPLICATE_COOLDOWN_MS,
): SOSMachineState {
  return {
    ...state,
    phase: 'cooldown',
    triggerCount: 0,
    firstTriggerAt: null,
    cooldownUntil: nowMs + cooldownMs,
  };
}
