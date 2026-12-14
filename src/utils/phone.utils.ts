const INDIA_COUNTRY_CODE = '+91';
const INDIAN_MOBILE_LENGTH = 10;
const VISIBLE_DIGITS_WHEN_MASKED = 4;
const SHORT_CODE_PATTERN = /^\d{3,5}$/;
const REPEATED_DIGIT_PATTERN = /^([6-9])\1{9}$/;

export function sanitizePhoneInput(input: string): string {
  const trimmed = input.trim();
  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = input.replace(/\D/g, '');
  return hasLeadingPlus ? `+${digits}` : digits;
}

export function isEmergencyShortcode(phone: string): boolean {
  return SHORT_CODE_PATTERN.test(phone.replace(/\D/g, ''));
}

export function toNationalDigits(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.length > INDIAN_MOBILE_LENGTH && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  if (digits.length > INDIAN_MOBILE_LENGTH && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

export function formatIndianPhone(phone: string): string {
  return `${INDIA_COUNTRY_CODE}${toNationalDigits(phone)}`;
}

export function validateIndianPhone(phone: string): boolean {
  if (/[^\d+\s()-]/.test(phone)) {
    return false;
  }
  const national = toNationalDigits(phone);
  if (!/^[6-9]\d{9}$/.test(national)) {
    return false;
  }
  if (REPEATED_DIGIT_PATTERN.test(national)) {
    return false;
  }
  return true;
}

export function maskPhone(phone: string): string {
  const national = toNationalDigits(phone);
  if (national.length <= VISIBLE_DIGITS_WHEN_MASKED) {
    return `${INDIA_COUNTRY_CODE}${national}`;
  }
  const visible = national.slice(-VISIBLE_DIGITS_WHEN_MASKED);
  const masked = 'X'.repeat(national.length - VISIBLE_DIGITS_WHEN_MASKED);
  return `${INDIA_COUNTRY_CODE}${masked}${visible}`;
}

export function getDialTarget(phone: string): string {
  const isShortcode = isEmergencyShortcode(phone);
  return isShortcode ? phone.replace(/\D/g, '') : formatIndianPhone(phone);
}

import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';

export interface DialerHandoffResult {
  opened: boolean;
  status: 'dialer_opened' | 'dialer_unavailable' | 'invalid_number';
  target: string;
  error?: string;
}

export function validateEmergencyDialTarget(phone: string): {
  valid: boolean;
  normalized: string;
  formatCategory: 'indian_mobile' | 'emergency_shortcode' | 'non_standard_configured' | 'invalid';
  warning?: string;
  reason?: string;
} {
  const trimmed = phone.trim();
  if (!trimmed || /[^\d+\s()-]/.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      formatCategory: 'invalid',
      reason: 'Invalid characters in phone number.',
    };
  }
  const digits = trimmed.replace(/\D/g, '');
  if (isEmergencyShortcode(digits)) {
    return {
      valid: true,
      normalized: digits,
      formatCategory: 'emergency_shortcode',
    };
  }
  if (/^(\d)\1{6,}$/.test(digits)) {
    return {
      valid: false,
      normalized: '',
      formatCategory: 'invalid',
      reason: 'Repeated-digit phone number is invalid.',
    };
  }
  if (validateIndianPhone(trimmed)) {
    return {
      valid: true,
      normalized: formatIndianPhone(trimmed),
      formatCategory: 'indian_mobile',
    };
  }
  // Preserve configured non-standard numbers (e.g. 11-digit 90596612006) without truncating or modifying
  if (digits.length >= 10 && digits.length <= 13) {
    return {
      valid: true,
      normalized: trimmed.startsWith('+') ? `+${digits}` : digits,
      formatCategory: 'non_standard_configured',
      warning: `Number has ${digits.length} digits and is not a standard 10-digit Indian mobile number. Verify before dialing.`,
    };
  }
  return {
    valid: false,
    normalized: '',
    formatCategory: 'invalid',
    reason: 'Phone number must be 10-13 digits or a valid emergency shortcode.',
  };
}

export async function initiateDialerHandoff(phone: string): Promise<DialerHandoffResult> {
  const check = validateEmergencyDialTarget(phone);
  if (!check.valid) {
    return {
      opened: false,
      status: 'invalid_number',
      target: '',
      error: check.reason,
    };
  }
  if (isAndroidNativeApp()) {
    try {
      const res = await SurakshakNative.openDialer({ phone: check.normalized });
      return {
        opened: res.opened,
        status: res.status,
        target: res.target ?? check.normalized,
        error: res.error,
      };
    } catch (err) {
      return {
        opened: false,
        status: 'dialer_unavailable',
        target: check.normalized,
        error: err instanceof Error ? err.message : 'Unable to open Android dialer.',
      };
    }
  }
  const telUrl = `tel:${check.normalized}`;
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      const link = document.createElement('a');
      link.href = telUrl;
      link.click();
      return {
        opened: true,
        status: 'dialer_opened',
        target: check.normalized,
      };
    } catch {
      return {
        opened: false,
        status: 'dialer_unavailable',
        target: check.normalized,
        error: 'Dialer handoff blocked by browser environment.',
      };
    }
  }
  return {
    opened: false,
    status: 'dialer_unavailable',
    target: check.normalized,
    error: 'No dialer available in this runtime.',
  };
}

export async function placeCall(phone: string): Promise<string> {
  const target = getDialTarget(phone);
  if (isAndroidNativeApp()) {
    try {
      await SurakshakNative.openDialer({ phone: target });
      return target;
    } catch {
      // Fall through to tel: link
    }
  }
  const telUrl = `tel:${target}`;
  if (typeof window !== 'undefined' && typeof window.location !== 'undefined') {
    try {
      const link = document.createElement('a');
      link.href = telUrl;
      link.click();
    } catch {
      // Fallback safely in restricted iframe/test environments
    }
  }
  return target;
}
