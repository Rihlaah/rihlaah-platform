import 'server-only';

import { translatorFor } from '@/lib/i18n/server/translator';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { SeasonLanguage } from '@/lib/services/hajj/season-language';
import type { HajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';

// Card #756: the Hajj answers of the site API follow the request language of the site call
// (Accept-Language, else the organization's default, else Dutch). A site has no visitor cookie.

const HAJJ_MESSAGES_NAMESPACE = 'hajj.public';
const HAJJ_DEFAULTS_NAMESPACE = 'hajj.public.defaults';

/** The sentences of the Hajj error codes, read once on first use. */
export function siteHajjLanguage(locale: EnabledLocale): HajjApiLanguage {
  let pending: Promise<Translate> | null = null;
  return {
    translator: () => {
      pending ??= translatorFor(locale, HAJJ_MESSAGES_NAMESPACE);
      return pending;
    },
  };
}

/** The language of a season's default texts (an organization's own template stays Dutch). */
export async function siteSeasonLanguage(locale: EnabledLocale): Promise<SeasonLanguage> {
  return { locale, translate: await translatorFor(locale, HAJJ_DEFAULTS_NAMESPACE) };
}
