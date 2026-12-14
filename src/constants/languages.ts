import type { Language } from '@/types/user.types';

export interface LanguageOption {
  code: Language;
  flag: string;
  native: string;
  englishName: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', flag: '🇬🇧', native: 'English', englishName: 'English' },
  { code: 'te', flag: '🇮🇳', native: 'తెలుగు', englishName: 'Telugu' },
  { code: 'hi', flag: '🇮🇳', native: 'हिन्दी', englishName: 'Hindi' },
  { code: 'mr', flag: '🇮🇳', native: 'मराठी', englishName: 'Marathi' },
];

export function languageLabel(code: Language): string {
  return LANGUAGE_OPTIONS.find((option) => option.code === code)?.native ?? code;
}
