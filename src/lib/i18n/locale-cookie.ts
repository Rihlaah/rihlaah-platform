import { type EnabledLocale, isEnabledLocale } from './locale-registry';

// Card #703 (CONTRACT section 4): the cookie holds an explicit choice; no
// cookie means "automatic" (the browser language). It is a preference, not a
// credential, so the browser may read and write it.

export const LOCALE_COOKIE_NAME = 'rihlaah_locale';

/** Request header the mobile app sends with its language on every call. */
export const APP_LOCALE_HEADER = 'x-app-locale';

const SECONDS_PER_YEAR = 31_536_000;

export function readLocaleCookie(value: string | null | undefined): EnabledLocale | null {
  return isEnabledLocale(value) ? value : null;
}

function secureFlag(): string {
  return typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
}

/** Browser only: remember an explicit choice for a year. */
export function writeLocaleCookie(locale: EnabledLocale): void {
  document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; Path=/; Max-Age=${SECONDS_PER_YEAR}; SameSite=Lax${secureFlag()}`;
}

/** Browser only: back to automatic (the browser language). */
export function clearLocaleCookie(): void {
  document.cookie = `${LOCALE_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag()}`;
}
