import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import type { CallWorkflowState, SmsRecipientResult, SmsWorkflowState } from '@/stores/sos.store';
import type { EmergencyContact } from '@/types/user.types';
import type { DialerHandoffResult } from '@/utils/phone.utils';
import { buildSmsComposerUrl, openSmsComposer } from '@/utils/sms.utils';

export interface OrderedSosContacts {
  primary: EmergencyContact | null;
  secondary: EmergencyContact | null;
  smsTargets: Array<{ name: string; phone: string; role: 'primary' | 'secondary' | 'other' }>;
  callOrder: EmergencyContact[];
}

export function resolveOrderedSosContacts(contacts: EmergencyContact[]): OrderedSosContacts {
  const personal = contacts.filter((c) => !c.isPredefined);
  const primary = personal.find((c) => c.isPrimary) ?? personal[0] ?? null;
  const secondary =
    personal.find((c) => c.id !== primary?.id && c.isSecondary) ??
    personal.find((c) => c.id !== primary?.id) ??
    null;

  const rest = personal
    .filter((c) => c.id !== primary?.id && c.id !== secondary?.id)
    .sort((a, b) => a.order - b.order);

  const orderedAll = [primary, secondary, ...rest].filter(
    (c): c is EmergencyContact => c !== null,
  );

  const smsTargets = orderedAll
    .filter((c) => c.smsEnabled !== false)
    .map((c) => ({
      name: c.name,
      phone: c.phone,
      role: (c.id === primary?.id
        ? 'primary'
        : c.id === secondary?.id
          ? 'secondary'
          : 'other') as 'primary' | 'secondary' | 'other',
    }));

  const callOrder = orderedAll.filter((c) => c.callEnabled !== false);
  return { primary, secondary, smsTargets, callOrder };
}

export async function sendSmsWithBoundedRetry(params: {
  incidentId: string;
  targets: Array<{ name: string; phone: string }>;
  message: string;
  autoDirectSmsEnabled: boolean;
  maxRetries?: number;
}): Promise<{
  smsMode: 'direct_sms' | 'composer_fallback';
  smsStatus: 'sent' | 'handoff_opened' | 'draft_requested' | 'failed';
  smsState: SmsWorkflowState;
  smsComposerUrl?: string;
  recipientResults: SmsRecipientResult[];
}> {
  const phones = params.targets.map((t) => t.phone);
  const maxRetries = Math.max(0, Math.min(2, params.maxRetries ?? 1));
  let directAttempted = false;
  let permissionDenied = false;
  const resultByPhone = new Map<string, SmsWorkflowState>();

  if (params.autoDirectSmsEnabled && isAndroidNativeApp()) {
    let pendingPhones = [...phones];
    for (let attempt = 0; attempt <= maxRetries && pendingPhones.length > 0; attempt += 1) {
      try {
        const res = await SurakshakNative.sendDirectSms({
          incidentId: params.incidentId,
          recipients: pendingPhones,
          message: params.message,
        });
        if (res.status === 'PERMISSION_REQUIRED') {
          permissionDenied = true;
          break;
        }
        if (res.status === 'SENDING' || res.status === 'SENT') {
          directAttempted = true;
          const failedSet = new Set(res.failedRecipients ?? []);
          for (const p of pendingPhones) {
            resultByPhone.set(p, failedSet.has(p) ? 'FAILED' : res.status);
          }
          pendingPhones = pendingPhones.filter((p) => failedSet.has(p));
          continue;
        }
        break;
      } catch {
        break;
      }
    }
  }

  if (directAttempted) {
    const recipientResults = params.targets.map((t) => ({
      phone: t.phone,
      name: t.name,
      status: resultByPhone.get(t.phone) ?? 'SENDING',
    }));
    const anySuccess = recipientResults.some(
      (r) => r.status === 'SENDING' || r.status === 'SENT' || r.status === 'DELIVERY_CONFIRMED',
    );
    return {
      smsMode: 'direct_sms',
      smsStatus: anySuccess ? 'sent' : 'failed',
      smsState: anySuccess ? (recipientResults[0]?.status ?? 'SENDING') : 'FAILED',
      recipientResults,
    };
  }

  const handoff = openSmsComposer(phones, params.message);
  const smsComposerUrl = handoff.url || buildSmsComposerUrl(phones, params.message);
  const fallbackState: SmsWorkflowState = permissionDenied
    ? 'PERMISSION_REQUIRED'
    : 'USER_ACTION_REQUIRED';

  return {
    smsMode: 'composer_fallback',
    smsStatus: handoff.opened ? 'handoff_opened' : 'draft_requested',
    smsState: fallbackState,
    smsComposerUrl,
    recipientResults: params.targets.map((t) => ({
      phone: t.phone,
      name: t.name,
      status: fallbackState,
    })),
  };
}

export async function executePrimarySecondaryCallPolicy(params: {
  targets: string[];
  incidentId: string;
  autoPrimaryCallEnabled: boolean;
  executePrimaryCallOnce: (
    phone: string,
    incidentId: string,
    allowDirectCall: boolean,
  ) => Promise<{ callState: CallWorkflowState; dialerResult: DialerHandoffResult | null }>;
  executeDialerHandoffOnce: (phone: string) => Promise<DialerHandoffResult | null>;
}): Promise<{
  callState: CallWorkflowState;
  dialerResult: DialerHandoffResult | null;
  attemptedTarget: string;
  usedSecondaryFallback: boolean;
}> {
  const [primaryPhone, secondaryPhone] = params.targets;
  const firstTarget = primaryPhone ?? '';

  if (!params.autoPrimaryCallEnabled) {
    const res = await params.executeDialerHandoffOnce(firstTarget);
    if ((!res || !res.opened) && secondaryPhone) {
      const secRes = await params.executeDialerHandoffOnce(secondaryPhone);
      return {
        callState: secRes?.opened ? 'DIALER_OPENED' : 'USER_ACTION_REQUIRED',
        dialerResult: secRes,
        attemptedTarget: secondaryPhone,
        usedSecondaryFallback: true,
      };
    }
    return {
      callState: res?.opened ? 'DIALER_OPENED' : 'USER_ACTION_REQUIRED',
      dialerResult: res,
      attemptedTarget: firstTarget,
      usedSecondaryFallback: false,
    };
  }

  const primaryRes = await params.executePrimaryCallOnce(firstTarget, params.incidentId, true);
  const primaryFailed =
    primaryRes.callState === 'FAILED' ||
    primaryRes.callState === 'DEVICE_UNSUPPORTED' ||
    primaryRes.dialerResult?.status === 'dialer_unavailable' ||
    primaryRes.dialerResult?.status === 'invalid_number';

  if (primaryFailed && secondaryPhone && secondaryPhone !== firstTarget) {
    const secondaryRes = await params.executePrimaryCallOnce(
      secondaryPhone,
      `${params.incidentId}_sec`,
      true,
    );
    return {
      callState: secondaryRes.callState,
      dialerResult: secondaryRes.dialerResult,
      attemptedTarget: secondaryPhone,
      usedSecondaryFallback: true,
    };
  }

  return {
    callState: primaryRes.callState,
    dialerResult: primaryRes.dialerResult,
    attemptedTarget: firstTarget,
    usedSecondaryFallback: false,
  };
}
