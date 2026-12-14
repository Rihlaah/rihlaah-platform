import 'server-only';

import { dutchText } from '@/lib/i18n/dutch-text';
import { getRequestTranslator } from '@/lib/i18n/server/translator';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the texts that API routes, guards and services answer with
// (catalog group common.server). The language is the one of the current
// request (cookie, x-app-locale, Accept-Language); a caller with no language
// signal, and code running outside a request, gets Dutch. The Dutch values are
// the literals the routes returned before the card, byte for byte.

const SERVER_NAMESPACE = 'common.server';

/** A translator for `common.server` in the language of the current request. */
export async function getServerTranslator(): Promise<Translate> {
  try {
    return await getRequestTranslator(SERVER_NAMESPACE);
  } catch {
    // Outside a request (a job, a script) there is no language to read.
    return dutchText(SERVER_NAMESPACE);
  }
}

/** Any catalog key (full path, e.g. `trips.list.noSubscription`) in the language of the current request. */
export async function appMessage(
  key: string,
  values?: Record<string, string | number>,
): Promise<string> {
  try {
    return (await getRequestTranslator())(key, values);
  } catch {
    return dutchText()(key, values);
  }
}

/** One `common.server` message in the language of the current request. */
export async function serverMessage(
  key: string,
  values?: Record<string, string | number>,
): Promise<string> {
  return (await getServerTranslator())(key, values);
}
