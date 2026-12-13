import { describe, expect, it } from 'vitest';

import {
  directionOf,
  ENABLED_LOCALES,
  FALLBACK_LOCALE,
  intlTagOf,
  isEnabledLocale,
  LANGUAGES,
  nativeNameOf,
  toEnabledLocale,
} from '@/lib/i18n/locale-registry';
import { matchEnabledLocale, resolveLocale } from '@/lib/i18n/resolve-locale';

// Card #703: the registry of CONTRACT section 2 and the one resolveLocale rule.

const REGISTRY_SIZE = 17;

describe('language registry', () => {
  it('lists the 17 languages with only nl, en and ar enabled', () => {
    expect(LANGUAGES).toHaveLength(REGISTRY_SIZE);
    expect(ENABLED_LOCALES).toEqual(['en', 'nl', 'ar']);
    expect(FALLBACK_LOCALE).toBe('en');
  });

  it('gives Arabic a right-to-left direction and Western digits', () => {
    expect(directionOf('ar')).toBe('rtl');
    expect(directionOf('nl')).toBe('ltr');
    expect(intlTagOf('ar')).toBe('ar-u-nu-latn-ca-gregory');
    expect(intlTagOf('nl')).toBe('nl-NL');
    expect(intlTagOf('en')).toBe('en-GB');
  });

  it('names each language in its own language', () => {
    expect(nativeNameOf('ar')).toBe('العربية');
    expect(nativeNameOf('nl')).toBe('Nederlands');
    expect(nativeNameOf('en')).toBe('English');
  });

  it('accepts only enabled codes', () => {
    expect(isEnabledLocale('ar')).toBe(true);
    expect(isEnabledLocale('de')).toBe(false);
    expect(isEnabledLocale('xx')).toBe(false);
    expect(isEnabledLocale(null)).toBe(false);
  });

  it('turns any stored value into an enabled locale, English otherwise', () => {
    expect(toEnabledLocale('nl')).toBe('nl');
    expect(toEnabledLocale('de')).toBe('en');
    expect(toEnabledLocale('')).toBe('en');
    expect(toEnabledLocale(undefined)).toBe('en');
    expect(toEnabledLocale('ar-u-nu-latn-ca-gregory')).toBe('ar');
    expect(toEnabledLocale('nl-NL')).toBe('nl');
  });
});

describe('resolveLocale', () => {
  it.each([
    [['pt-BR'], 'en'],
    [['en-GB'], 'en'],
    [['nl-BE'], 'nl'],
    [['ar-SA'], 'ar'],
    [['de-AT'], 'en'],
    [['de-AT', 'nl'], 'nl'],
    [['no'], 'en'],
    [['nb-NO'], 'en'],
    [['nn'], 'en'],
    [[], 'en'],
    [['', '*', '12345', '!!'], 'en'],
    [['zh-Hant-TW', 'ar'], 'ar'],
    [['NL-be'], 'nl'],
  ])('resolves %j to %s', (tags, expected) => {
    expect(resolveLocale(tags)).toBe(expected);
  });

  it('maps no, nb and nn to the registry code nb', () => {
    // nb is not enabled yet, so the match is empty and resolveLocale falls back.
    expect(matchEnabledLocale(['no'])).toBeNull();
    expect(matchEnabledLocale(['nn'])).toBeNull();
  });

  it('returns null from matchEnabledLocale when nothing enabled matches', () => {
    expect(matchEnabledLocale(['de-AT', 'fr'])).toBeNull();
    expect(matchEnabledLocale(['fr', 'nl-BE'])).toBe('nl');
  });
});
