import 'server-only';

import { headers } from 'next/headers';

import { PUBLIC_PAGE_CONTEXT_HEADER } from '@/lib/i18n/public-page-context';

import { readPublicPageLocaleFacts } from './public-page-locale';

// Card #703: the language switcher belongs on the default public pages only.
// A page that renders an organisation's own template is always Dutch, so a
// choice there would do nothing; this answers the same question the request
// language does (one cached organisation read per request).

/** True when the visitor may choose a language on the page being rendered. */
export async function isLanguageChoiceOffered(): Promise<boolean> {
  const headerStore = await headers();
  const facts = await readPublicPageLocaleFacts(headerStore.get(PUBLIC_PAGE_CONTEXT_HEADER));
  return !facts.forceDutch;
}
