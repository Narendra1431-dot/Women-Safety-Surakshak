import type { Language } from '@/types/user.types';

export interface LanguageOption {
  code: Language;
  flag: string;
  native: string;
  englishName: string;
  bcp47: string;
  direction: 'ltr' | 'rtl';
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', flag: '🇬🇧', native: 'English', englishName: 'English', bcp47: 'en-IN', direction: 'ltr' },
  { code: 'te', flag: '🇮🇳', native: 'తెలుగు', englishName: 'Telugu', bcp47: 'te-IN', direction: 'ltr' },
  { code: 'hi', flag: '🇮🇳', native: 'हिन्दी', englishName: 'Hindi', bcp47: 'hi-IN', direction: 'ltr' },
  { code: 'mr', flag: '🇮🇳', native: 'मराठी', englishName: 'Marathi', bcp47: 'mr-IN', direction: 'ltr' },
];

export const SUPPORTED_LANGUAGE_CODES: readonly Language[] = LANGUAGE_OPTIONS.map((o) => o.code);

export function isSupportedLanguage(code: string | undefined | null): code is Language {
  return SUPPORTED_LANGUAGE_CODES.includes(code as Language);
}

export function normalizeLanguageCode(raw: string | undefined | null): Language {
  if (!raw) return 'en';
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  return isSupportedLanguage(base) ? base : 'en';
}

export function getLanguageBcp47(code: Language): string {
  return LANGUAGE_OPTIONS.find((o) => o.code === code)?.bcp47 ?? 'en-IN';
}

export function languageLabel(code: Language): string {
  return LANGUAGE_OPTIONS.find((option) => option.code === code)?.native ?? code;
}
