import { decideRequestLocale } from '@/lib/i18n/request-locale';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #756: a site API call carries no cookie and no page context. Its
// language is the visitor's Accept-Language (the site server forwards it),
// then the organisation's default, then Dutch.
export function siteRequestLocale(input: {
  acceptLanguage: string | null;
  organizationDefault: string | null;
}): EnabledLocale {
  return decideRequestLocale({
    cookieValue: null,
    appLocaleHeader: null,
    acceptLanguage: input.acceptLanguage,
    organizationDefault: input.organizationDefault,
    signedIn: false,
    forceDutch: false,
  });
}
