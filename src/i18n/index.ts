import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { STORAGE_KEYS } from '@/constants/storage';
import en from '@/i18n/locales/en.json';
import hi from '@/i18n/locales/hi.json';
import mr from '@/i18n/locales/mr.json';
import te from '@/i18n/locales/te.json';
import type { Language } from '@/types/user.types';

function getSavedLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.APP_LANGUAGE);
    if (saved === 'en' || saved === 'hi' || saved === 'mr' || saved === 'te') {
      return saved;
    }
  } catch {
    // ignore storage errors in test/restricted contexts
  }
  return 'en';
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
    mr: { translation: mr },
    te: { translation: te },
  },
  lng: getSavedLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export async function changeLanguage(language: Language): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEYS.APP_LANGUAGE, language);
    const cachedRaw = localStorage.getItem(STORAGE_KEYS.USER_PROFILE_CACHE);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as Record<string, unknown>;
      parsed.language = language;
      localStorage.setItem(STORAGE_KEYS.USER_PROFILE_CACHE, JSON.stringify(parsed));
    }
  } catch {
    // ignore storage error
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language;
  }
  await i18n.changeLanguage(language);
}

export default i18n;
