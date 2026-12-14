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
