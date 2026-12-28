import 'server-only';

import { cookies, headers } from 'next/headers';

import { APP_LOCALE_HEADER, LOCALE_COOKIE_NAME } from '@/lib/i18n/locale-cookie';
import { PUBLIC_PAGE_CONTEXT_HEADER } from '@/lib/i18n/public-page-context';
import { decideRequestLocale } from '@/lib/i18n/request-locale';
import { hasSessionCookie } from '@/lib/security/cross-site-request';

import { readPublicPageLocaleFacts } from './public-page-locale';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #703: collects the facts of the current request and decides its
// language (rules in request-locale.ts).

export interface RequestLanguage {
  locale: EnabledLocale;
  /** The request renders an organisation (custom) template: Dutch by force. */
  forceDutch: boolean;
}

export async function resolveRequestLanguage(): Promise<RequestLanguage> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const pageFacts = await readPublicPageLocaleFacts(headerStore.get(PUBLIC_PAGE_CONTEXT_HEADER));
  const locale = decideRequestLocale({
    cookieValue: cookieStore.get(LOCALE_COOKIE_NAME)?.value,
    appLocaleHeader: headerStore.get(APP_LOCALE_HEADER),
    acceptLanguage: headerStore.get('accept-language'),
    organizationDefault: pageFacts.organizationDefault,
    signedIn: hasSessionCookie(cookieStore.getAll().map((cookie) => cookie.name)),
    forceDutch: pageFacts.forceDutch,
  });
  return { locale, forceDutch: pageFacts.forceDutch };
}

export async function resolveRequestAppLocale(): Promise<EnabledLocale> {
  return (await resolveRequestLanguage()).locale;
}
