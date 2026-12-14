import 'server-only';

import { APP_LOCALE_HEADER, LOCALE_COOKIE_NAME } from '@/lib/i18n/locale-cookie';
import { serializePublicPageContext } from '@/lib/i18n/public-page-context';
import { decideRequestLocale } from '@/lib/i18n/request-locale';
import { readPublicPageLocaleFacts } from '@/lib/i18n/server/public-page-locale';
import { translatorFor } from '@/lib/i18n/server/translator';
import { hasSessionCookie } from '@/lib/security/cross-site-request';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { NextRequest } from 'next/server';

// Card #703: the language of a public Hajj API answer. The route path names the
// organisation (/api/public/hajj/<org>/<season>/...), so the answer follows the
// same rule as the page without depending on the Referer a partner proxy may
// drop: an organisation with its own skin (Celebrity Holidays) is answered in
// Dutch whatever the cookie or browser says; the generic page gets the visitor's
// language (cookie, browser, organisation default, English).

const HAJJ_MESSAGES_NAMESPACE = 'hajj.public';

export interface HajjApiLanguage {
  /** The translator for `hajj.public`; the language is decided once, on first use. */
  translator: () => Promise<Translate>;
}

async function readFacts(organizationSlug: string) {
  try {
    return await readPublicPageLocaleFacts(
      serializePublicPageContext({ kind: 'hajj-page', organizationSlug }),
    );
  } catch (error) {
    // Without the organisation the skin is unknown: Dutch is what every skin has.
    console.error('[hajj-api] language of the organisation unknown', error);
    return { forceDutch: true, organizationDefault: null };
  }
}

async function decideLanguage(req: NextRequest, organizationSlug: string): Promise<EnabledLocale> {
  const facts = await readFacts(organizationSlug);
  return decideRequestLocale({
    cookieValue: req.cookies.get(LOCALE_COOKIE_NAME)?.value,
    appLocaleHeader: req.headers.get(APP_LOCALE_HEADER),
    acceptLanguage: req.headers.get('accept-language'),
    organizationDefault: facts.organizationDefault,
    signedIn: hasSessionCookie(req.cookies.getAll().map((cookie) => cookie.name)),
    forceDutch: facts.forceDutch,
  });
}

/** Lazy on purpose: a success answer carries no text, so it costs no organisation read. */
export function hajjApiLanguage(req: NextRequest, organizationSlug: string): HajjApiLanguage {
  let pending: Promise<Translate> | null = null;
  return {
    translator: () => {
      pending ??= decideLanguage(req, organizationSlug).then((locale) =>
        translatorFor(locale, HAJJ_MESSAGES_NAMESPACE),
      );
      return pending;
    },
  };
}
