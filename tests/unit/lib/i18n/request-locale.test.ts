import { describe, expect, it } from 'vitest';

import { LOCALE_COOKIE_NAME, readLocaleCookie } from '@/lib/i18n/locale-cookie';
import { decideRequestLocale, parseAcceptLanguage } from '@/lib/i18n/request-locale';

// Card #703 (CONTRACT sections 1 and 4): custom template (Dutch) → cookie →
// x-app-locale (the mobile app) → browser language → the organisation's
// default (signed-out visitors on a default public page) → Dutch for a
// request with no language signal at all, else English.

const NO_FACTS = {
  cookieValue: undefined,
  appLocaleHeader: null,
  acceptLanguage: null,
  organizationDefault: null,
  signedIn: false,
  forceDutch: false,
};

describe('parseAcceptLanguage', () => {
  it('orders the tags by quality and drops the wildcard', () => {
    expect(parseAcceptLanguage('de-DE,de;q=0.9,ar;q=0.95,en;q=0.7,*;q=0.1')).toEqual([
      'de-DE',
      'ar',
      'de',
      'en',
    ]);
  });

  it('treats an empty or missing header as no tags', () => {
    expect(parseAcceptLanguage(null)).toEqual([]);
    expect(parseAcceptLanguage('')).toEqual([]);
  });

  it('skips tags with a zero or broken quality', () => {
    expect(parseAcceptLanguage('nl;q=0, ar;q=abc, en')).toEqual(['en']);
  });
});

describe('readLocaleCookie', () => {
  it('uses the agreed cookie name', () => {
    expect(LOCALE_COOKIE_NAME).toBe('rihlaah_locale');
  });

  it('accepts only an enabled code', () => {
    expect(readLocaleCookie('ar')).toBe('ar');
    expect(readLocaleCookie('de')).toBeNull();
    expect(readLocaleCookie('')).toBeNull();
    expect(readLocaleCookie(undefined)).toBeNull();
  });
});

describe('decideRequestLocale', () => {
  it('prefers the cookie over the browser language', () => {
    expect(
      decideRequestLocale({ ...NO_FACTS, cookieValue: 'ar', acceptLanguage: 'nl-NL,nl;q=0.9' }),
    ).toBe('ar');
  });

  it('uses the browser language without a cookie', () => {
    expect(decideRequestLocale({ ...NO_FACTS, acceptLanguage: 'nl-BE,en;q=0.5' })).toBe('nl');
  });

  it('ignores a cookie that holds a disabled or broken value', () => {
    expect(decideRequestLocale({ ...NO_FACTS, cookieValue: 'de', acceptLanguage: 'ar' })).toBe(
      'ar',
    );
  });

  it('falls back to the organisation default for a signed-out visitor', () => {
    expect(
      decideRequestLocale({ ...NO_FACTS, acceptLanguage: 'de-AT', organizationDefault: 'nl' }),
    ).toBe('nl');
  });

  it('skips the organisation default for a signed-in user (automatic = browser, else English)', () => {
    expect(
      decideRequestLocale({
        ...NO_FACTS,
        acceptLanguage: 'de-AT',
        organizationDefault: 'nl',
        signedIn: true,
      }),
    ).toBe('en');
  });

  it('ignores an organisation default that is not enabled', () => {
    expect(
      decideRequestLocale({ ...NO_FACTS, acceptLanguage: 'fr', organizationDefault: 'de' }),
    ).toBe('en');
    expect(decideRequestLocale({ ...NO_FACTS, organizationDefault: 'de' })).toBe('nl');
  });

  it('answers a request without any language signal in Dutch', () => {
    expect(decideRequestLocale(NO_FACTS)).toBe('nl');
    expect(
      decideRequestLocale({
        ...NO_FACTS,
        cookieValue: '',
        appLocaleHeader: '',
        acceptLanguage: '',
      }),
    ).toBe('nl');
    expect(decideRequestLocale({ ...NO_FACTS, signedIn: true })).toBe('nl');
  });

  it('gives English to a request whose signal matches no enabled language', () => {
    expect(decideRequestLocale({ ...NO_FACTS, acceptLanguage: 'de-AT' })).toBe('en');
    expect(decideRequestLocale({ ...NO_FACTS, appLocaleHeader: 'de' })).toBe('en');
    expect(decideRequestLocale({ ...NO_FACTS, cookieValue: 'de' })).toBe('en');
  });

  it('lets the organisation default answer a request without any language signal', () => {
    expect(decideRequestLocale({ ...NO_FACTS, organizationDefault: 'ar' })).toBe('ar');
  });

  it('reads x-app-locale after the cookie and before Accept-Language', () => {
    expect(decideRequestLocale({ ...NO_FACTS, appLocaleHeader: 'ar', acceptLanguage: 'nl' })).toBe(
      'ar',
    );
    expect(
      decideRequestLocale({
        ...NO_FACTS,
        cookieValue: 'en',
        appLocaleHeader: 'ar',
        acceptLanguage: 'nl',
      }),
    ).toBe('en');
  });

  it('ignores an x-app-locale value that is not an enabled language', () => {
    expect(decideRequestLocale({ ...NO_FACTS, appLocaleHeader: 'de', acceptLanguage: 'ar' })).toBe(
      'ar',
    );
    expect(decideRequestLocale({ ...NO_FACTS, appLocaleHeader: 'xx-YY' })).toBe('en');
  });

  it('forces Dutch for a custom template, whatever the cookie or browser say', () => {
    expect(
      decideRequestLocale({
        ...NO_FACTS,
        cookieValue: 'ar',
        acceptLanguage: 'en',
        organizationDefault: 'en',
        forceDutch: true,
      }),
    ).toBe('nl');
  });
});
