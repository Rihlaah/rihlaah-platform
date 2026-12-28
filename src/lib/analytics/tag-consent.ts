import {
  ACCEPTED_COOKIE_PATTERN,
  type AnalyticsConsent,
  APP_HOST_PATTERN,
  isConsentAsked,
} from '@/lib/consent/analytics-consent';

// Card #670: the organization's GA4 (Consent Mode v2) and Meta pixel follow the
// visitor's choice. The bootstraps read the cookie themselves, so they are right
// whenever next/script runs them. The app host has no banner and stays as it was, and so does
// a build without PostHog: denying there would block the tags for good, as nobody is asked.

const CONSENT_TYPES = [
  'ad_storage',
  'ad_user_data',
  'ad_personalization',
  'analytics_storage',
] as const;

// _ga, _ga_<stream>, _gid, _gat*, _gcl* (Google) and _fbp, _fbc (Meta).
const TRACKING_COOKIE_NAME = /^(_ga|_gid|_gat|_gcl|_fbp|_fbc)/;

type ConsentValue = 'granted' | 'denied';

function consentState(value: ConsentValue): Record<string, ConsentValue> {
  return Object.fromEntries(CONSENT_TYPES.map((type) => [type, value]));
}

const needsConsent = `!${APP_HOST_PATTERN}.test(location.hostname)`;
const hasAccepted = `${ACCEPTED_COOKIE_PATTERN}.test(document.cookie)`;

/** Runs before gtag.js or gtm.js gets its first command. */
export function gtagConsentBootstrap(): string {
  if (!isConsentAsked()) {
    return '';
  }
  return `(function(){window.dataLayer=window.dataLayer||[];function g(){window.dataLayer.push(arguments);}window.rihlaahConsentGtag=g;
if(${needsConsent}){g('consent','default',${JSON.stringify(consentState('denied'))});
if(${hasAccepted}){g('consent','update',${JSON.stringify(consentState('granted'))});}}})();`;
}

/** Runs before `fbq('init')`: a revoked pixel sends nothing and sets no cookie. */
export function metaConsentBootstrap(): string {
  if (!isConsentAsked()) {
    return '';
  }
  return `if(${needsConsent}){fbq('consent','revoke');if(${hasAccepted}){fbq('consent','grant');}}`;
}

type TagWindow = Window & {
  /** Defined by gtagConsentBootstrap: gtag reads commands as `arguments` objects. */
  rihlaahConsentGtag?: (command: 'consent', action: 'update', state: object) => void;
  fbq?: (command: 'consent', action: 'grant' | 'revoke') => void;
};

function expireCookie(name: string): void {
  const labels = window.location.hostname.split('.');
  const parentDomains = labels.map((_label, index) => labels.slice(index).join('.'));
  for (const domain of ['', ...parentDomains.flatMap((parent) => [parent, `.${parent}`])]) {
    const scope = domain ? `; domain=${domain}` : '';
    document.cookie = `${name}=; path=/; max-age=0${scope}`;
  }
}

function removeTrackingCookies(): void {
  document.cookie
    .split(';')
    .map((cookie) => cookie.split('=')[0].trim())
    .filter((name) => TRACKING_COOKIE_NAME.test(name))
    .forEach(expireCookie);
}

/** A click in the consent banner, for tags that are already on the page. */
export function applyTagConsent(choice: AnalyticsConsent): void {
  const accepted = choice === 'accepted';
  const tagWindow = window as TagWindow;
  tagWindow.rihlaahConsentGtag?.(
    'consent',
    'update',
    consentState(accepted ? 'granted' : 'denied'),
  );
  tagWindow.fbq?.('consent', accepted ? 'grant' : 'revoke');
  if (!accepted) {
    removeTrackingCookies();
  }
}
