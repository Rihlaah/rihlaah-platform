import { createTranslator } from 'next-intl';

import { hasSessionCookie } from '@/lib/security/cross-site-request';

import { APP_LOCALE_HEADER, LOCALE_COOKIE_NAME } from './locale-cookie';
import { directionOf, type EnabledLocale, intlTagOf } from './locale-registry';
import arAuth from './messages/ar/auth.json';
import arCommon from './messages/ar/common.json';
import enAuth from './messages/en/auth.json';
import enCommon from './messages/en/common.json';
import nlAuth from './messages/nl/auth.json';
import nlCommon from './messages/nl/common.json';
import { decideRequestLocale } from './request-locale';

import type { MessageTree } from './messages/load-messages';
import type { Translate } from './translate';
import type { NextRequest } from 'next/server';

// Card #703: the texts the proxy answers itself (refused request, no access,
// session expired, server unreachable and its error page). The proxy cannot
// load the whole catalog on every request, so it reads only the two files it
// needs. A request without any language signal stays Dutch.

const MESSAGES: Record<EnabledLocale, MessageTree> = {
  nl: { auth: nlAuth, common: nlCommon },
  en: { auth: enAuth, common: enCommon },
  ar: { auth: arAuth, common: arCommon },
};

/** The language of a request the proxy answers: cookie, x-app-locale, Accept-Language. */
export function proxyLocaleOf(request: Pick<NextRequest, 'headers' | 'cookies'>): EnabledLocale {
  return decideRequestLocale({
    cookieValue: request.cookies.get(LOCALE_COOKIE_NAME)?.value,
    appLocaleHeader: request.headers.get(APP_LOCALE_HEADER),
    acceptLanguage: request.headers.get('accept-language'),
    organizationDefault: null,
    signedIn: hasSessionCookie(request.cookies.getAll().map((cookie) => cookie.name)),
    forceDutch: false,
  });
}

/** A translator for `namespace` ("auth.session", "common.server.proxy") in `locale`. */
export function proxyTranslator(locale: EnabledLocale, namespace: string): Translate {
  const translate = createTranslator({
    locale: intlTagOf(locale),
    messages: MESSAGES[locale],
    namespace,
  });
  return translate as unknown as Translate;
}

/** Attributes of the `<html>` tag of a proxy error page; Dutch and English stay as they were. */
export function htmlLanguageAttributes(locale: EnabledLocale): string {
  const direction = directionOf(locale) === 'rtl' ? ' dir="rtl"' : '';
  return `lang="${locale}"${direction}`;
}
