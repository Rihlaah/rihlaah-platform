import 'server-only';

import { getAppLocale } from '@/lib/i18n/server/app-locale';
import { translatorFor } from '@/lib/i18n/server/translator';

import type { ResultLanguage } from '@/lib/utils/booking-result-language';

// Card #703: the language of the page being rendered, for the values a result
// page builds on the server (date range, payment method label). A custom
// template page is Dutch, so those values are Dutch there too.

export async function getResultLanguage(): Promise<ResultLanguage> {
  const locale = await getAppLocale();
  return { locale, translate: await translatorFor(locale, 'public') };
}
