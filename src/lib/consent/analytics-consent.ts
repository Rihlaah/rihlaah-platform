// Card #670: the visitor's choice about recording and analytics on the public
// pages. One first-party cookie per host; PostHog, GA4 and Meta all follow it.

export type AnalyticsConsent = 'accepted' | 'rejected';

export const CONSENT_COOKIE = 'rihlaah_consent';
// Six months, then the visitor is asked again.
const CONSENT_MAX_AGE_DAYS = 182;
const SECONDS_PER_DAY = 86_400;
const CONSENT_MAX_AGE_SECONDS = CONSENT_MAX_AGE_DAYS * SECONDS_PER_DAY;
const CONSENT_CHANGED_EVENT = 'rihlaah:consent-changed';

// Both patterns are also inlined into the tag bootstraps
// (lib/analytics/tag-consent.ts): keep them plain, flags `i` at most.
export const APP_HOST_PATTERN = /(^|\.)app\.rihlaah\.com$/i;
export const ACCEPTED_COOKIE_PATTERN = /(^|; )rihlaah_consent=accepted(;|$)/;
const CONSENT_COOKIE_PATTERN = /(?:^|; )rihlaah_consent=(accepted|rejected)(?:;|$)/;

/**
 * PostHog is optional: a build without its key asks nothing and leaves the
 * organization's own tags alone. Next.js inlines the key, so a change needs a new build.
 */
export function isConsentAsked(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);
}

/** The signed-in app host has no banner; every other host is a public page. */
export function isConsentRequiredHost(hostname: string): boolean {
  return isConsentAsked() && !APP_HOST_PATTERN.test(hostname);
}

export function readAnalyticsConsent(): AnalyticsConsent | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const match = CONSENT_COOKIE_PATTERN.exec(document.cookie);
  return (match?.[1] as AnalyticsConsent | undefined) ?? null;
}

export function writeAnalyticsConsent(choice: AnalyticsConsent): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  const attributes = `path=/; max-age=${CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  document.cookie = `${CONSENT_COOKIE}=${choice}; ${attributes}`;
  window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
}

export function subscribeToAnalyticsConsent(listener: () => void): () => void {
  window.addEventListener(CONSENT_CHANGED_EVENT, listener);
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, listener);
}
