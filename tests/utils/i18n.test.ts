import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getLanguageBcp47,
  LANGUAGE_OPTIONS,
  normalizeLanguageCode,
} from '@/constants/languages';
import { STORAGE_KEYS } from '@/constants/storage';
import i18n, { changeLanguage, resolveInitialLanguage } from '@/i18n';
import en from '@/i18n/locales/en.json';
import hi from '@/i18n/locales/hi.json';
import mr from '@/i18n/locales/mr.json';
import te from '@/i18n/locales/te.json';

type Catalogue = { [key: string]: string | Catalogue };

function flatten(source: Catalogue, prefix = ''): string[] {
  return Object.entries(source).flatMap(([key, value]) => {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    return typeof value === 'string' ? [path] : flatten(value, path);
  });
}

function getNestedValue(catalogue: Catalogue, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, segment) => {
    if (acc !== null && typeof acc === 'object') {
      return (acc as Catalogue)[segment];
    }
    return undefined;
  }, catalogue);
}

const enKeys = flatten(en).sort();

describe('translation catalogues', () => {
  it.each([
    ['hi', hi],
    ['mr', mr],
    ['te', te],
  ])('%s has exactly the same key set as en', (_language, catalogue) => {
    expect(flatten(catalogue as Catalogue).sort()).toEqual(enKeys);
  });

  it('every English string is non-empty', () => {
    const blanks = flatten(en as Catalogue).filter(
      (key) => getNestedValue(en as Catalogue, key) === '',
    );
    expect(blanks).toHaveLength(0);
  });

  it.each([
    ['hi', hi],
    ['mr', mr],
    ['te', te],
  ])('%s has no missing or empty translations', (_language, catalogue) => {
    const blanks = flatten(catalogue as Catalogue).filter(
      (key) => getNestedValue(catalogue as Catalogue, key) === '',
    );
    expect(blanks).toEqual([]);
  });

  it.each([
    ['hi', hi],
    ['mr', mr],
    ['te', te],
  ])('%s preserves interpolation placeholders from en', (_language, catalogue) => {
    const mismatched = enKeys.filter((key) => {
      const enVal = String(getNestedValue(en as Catalogue, key) ?? '');
      const locVal = String(getNestedValue(catalogue as Catalogue, key) ?? '');
      const pEn = (enVal.match(/\{\{[^}]+\}\}/g) ?? []).sort().join(',');
      const pLoc = (locVal.match(/\{\{[^}]+\}\}/g) ?? []).sort().join(',');
      return pEn !== pLoc;
    });
    expect(mismatched).toEqual([]);
  });
});

describe('global dynamic language system', () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.restoreAllMocks();
    await changeLanguage('en');
  });

  it('cycles en -> te -> hi -> mr -> en, persists selection, and cancels obsolete queued speech', async () => {
    const cancelSpy = vi.fn();
    vi.stubGlobal('speechSynthesis', {
      speak: vi.fn(),
      cancel: cancelSpy,
      getVoices: () => [],
    });

    for (const lang of ['te', 'hi', 'mr', 'en'] as const) {
      await changeLanguage(lang);
      expect(i18n.language).toBe(lang);
      expect(localStorage.getItem(STORAGE_KEYS.APP_LANGUAGE)).toBe(lang);
      expect(document.documentElement.lang).toBe(lang);
    }
    expect(cancelSpy).toHaveBeenCalledTimes(4);
  });

  it('validates invalid locales to safe English fallback and respects saved preference over device language', () => {
    expect(normalizeLanguageCode('te-IN')).toBe('te');
    expect(normalizeLanguageCode('xx-INVALID')).toBe('en');
    expect(getLanguageBcp47('mr')).toBe('mr-IN');
    expect(LANGUAGE_OPTIONS.map((o) => o.code)).toEqual(['en', 'te', 'hi', 'mr']);

    localStorage.setItem(STORAGE_KEYS.APP_LANGUAGE, 'hi');
    vi.stubGlobal('navigator', { ...navigator, language: 'te-IN', languages: ['te-IN'] });
    expect(resolveInitialLanguage()).toBe('hi');

    localStorage.removeItem(STORAGE_KEYS.APP_LANGUAGE);
    expect(resolveInitialLanguage()).toBe('te');
  });
});
