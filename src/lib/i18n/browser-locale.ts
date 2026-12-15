import { APP_LOCALE_HEADER, LOCALE_COOKIE_NAME, readLocaleCookie } from './locale-cookie';
import { type EnabledLocale, FALLBACK_LOCALE } from './locale-registry';
import { resolveLocale } from './resolve-locale';

// Card #703: the language of a page that renders outside the i18n provider (the
// root error boundary). Same order as the server: an explicit cookie choice,
// then the browser language, then English. Browser only.

function cookieValue(name: string): string | null {
  const prefix = `${name}=`;
  const entry = document.cookie.split('; ').find((part) => part.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
}

export function detectBrowserLocale(): EnabledLocale {
  if (typeof document === 'undefined') {
    return FALLBACK_LOCALE;
  }
  const chosen = readLocaleCookie(cookieValue(LOCALE_COOKIE_NAME));
  return chosen ?? resolveLocale(navigator.languages ?? [navigator.language]);
}

/**
 * Browser only: the language header for an edge function that answers in the
 * request language (it lists `x-app-locale` in its CORS headers). Without it
 * the function answers in Dutch.
 */
export function appLocaleHeaders(): Record<string, string> {
  return { [APP_LOCALE_HEADER]: detectBrowserLocale() };
}
