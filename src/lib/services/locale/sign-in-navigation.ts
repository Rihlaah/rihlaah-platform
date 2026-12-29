import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import { resolveLocale } from '@/lib/i18n/resolve-locale';

import type { LocaleChoice } from './locale-preference-client';

// Card #703: the root layout keeps the messages of the language it rendered
// with, and a client navigation (router.push) keeps the root layout. After a
// sign-in that changed the language cookie, the next page is therefore opened
// with a full navigation; when the language did not change nothing differs
// from a plain client navigation.

/** The language the next request will have, from what the sync saw. */
export function languageAfterSync(
  choice: LocaleChoice | null | undefined,
  browserLanguages: readonly string[],
): EnabledLocale | null {
  if (!choice) {
    return null;
  }
  return choice === 'automatic' ? resolveLocale(browserLanguages) : choice;
}

/** True when the page that is about to open speaks another language than the one on screen. */
export function languageChanged(
  renderedLocale: EnabledLocale,
  choice: LocaleChoice | null | undefined,
  browserLanguages: readonly string[],
): boolean {
  const next = languageAfterSync(choice, browserLanguages);
  return next !== null && next !== renderedLocale;
}

/** Browser only: load the page from the server, so the root layout renders again. */
export function openPageInNewLanguage(path: string): void {
  window.location.assign(path);
}
