import 'server-only';

import { getLocale } from 'next-intl/server';

import { type EnabledLocale, toEnabledLocale } from '@/lib/i18n/locale-registry';

// Card #703: next-intl's locale is the registry's Intl tag (so ICU plurals and
// formatters show Western digits in Arabic); the app works with the short code.

/** The active app locale ("nl", "en", "ar") in a server component, route or action. */
export async function getAppLocale(): Promise<EnabledLocale> {
  return toEnabledLocale(await getLocale());
}
