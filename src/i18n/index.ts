import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  isSupportedLanguage,
  LANGUAGE_OPTIONS,
  normalizeLanguageCode,
} from '@/constants/languages';
import { STORAGE_KEYS } from '@/constants/storage';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import en from '@/i18n/locales/en.json';
import hi from '@/i18n/locales/hi.json';
import mr from '@/i18n/locales/mr.json';
import te from '@/i18n/locales/te.json';
import type { Language } from '@/types/user.types';

export function resolveInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.APP_LANGUAGE);
    if (isSupportedLanguage(saved)) {
      return saved;
    }
    const cachedRaw = localStorage.getItem(STORAGE_KEYS.USER_PROFILE_CACHE);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { language?: string };
      if (isSupportedLanguage(parsed.language)) {
        return parsed.language;
      }
    }
  } catch {
    // ignore storage errors in test/restricted contexts
  }
  if (typeof navigator !== 'undefined') {
    const navLang = navigator.languages?.[0] ?? navigator.language;
    return normalizeLanguageCode(navLang);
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
  lng: resolveInitialLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export async function changeLanguage(language: Language | string): Promise<void> {
  const normalized = normalizeLanguageCode(language);
  const meta = LANGUAGE_OPTIONS.find((o) => o.code === normalized);
  try {
    localStorage.setItem(STORAGE_KEYS.APP_LANGUAGE, normalized);
    const cachedRaw = localStorage.getItem(STORAGE_KEYS.USER_PROFILE_CACHE);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as Record<string, unknown>;
      parsed.language = normalized;
      localStorage.setItem(STORAGE_KEYS.USER_PROFILE_CACHE, JSON.stringify(parsed));
    }
  } catch {
    // ignore storage error
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized;
    document.documentElement.dir = meta?.direction ?? 'ltr';
  }
  // Cancel obsolete queued TTS in previous language
  if (isAndroidNativeApp()) {
    void SurakshakNative.stopSpeaking().catch(() => undefined);
  } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  await i18n.changeLanguage(normalized);
}

export default i18n;
