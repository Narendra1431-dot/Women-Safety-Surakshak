import { describe, expect, it } from 'vitest';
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
});
