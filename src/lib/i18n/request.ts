import { getRequestConfig } from 'next-intl/server';

import { DEFAULT_TIME_ZONE } from './format';
import { intlTagOf, toEnabledLocale } from './locale-registry';
import { loadMessages } from './messages/load-messages';
import { resolveRequestAppLocale } from './server/request-app-locale';

// Card #703: next-intl without locale routing. The plugin in next.config.ts
// points here. The locale handed to next-intl is the registry's Intl tag
// (Arabic: Western digits, Gregorian calendar); getAppLocale() and
// useAppLocale() turn it back into the short code.

export default getRequestConfig(async ({ locale: explicitLocale }) => {
  const appLocale = explicitLocale
    ? toEnabledLocale(explicitLocale)
    : await resolveRequestAppLocale();
  return {
    locale: intlTagOf(appLocale),
    messages: await loadMessages(appLocale),
    timeZone: DEFAULT_TIME_ZONE,
  };
});
