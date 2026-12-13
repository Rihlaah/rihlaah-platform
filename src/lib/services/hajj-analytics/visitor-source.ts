import type { HajjVisitorSource } from './hajj-event-types';

// Card #687: where a visitor came from, decided once per session. Pure: the browser reads
// (utm_source, referrer, own host) live in session-source.ts.

export interface VisitorSourceInput {
  utmSource: string | null;
  referrerHost: string | null;
  referrerPath?: string | null;
  // Host and path of the page being viewed.
  pageHost: string;
  pagePath?: string | null;
  // Custom booking domain of the organization (its own website), when it has one.
  websiteHost?: string | null;
}

const RIHLAAH_SITES = ['rihlaah.com', 'vercel.app'];
const SITE_LABEL_COUNT = 2;

const SOCIAL_HOSTS = [
  'facebook.com',
  'fb.com',
  'instagram.com',
  'tiktok.com',
  'lnkd.in',
  'linkedin.com',
  'x.com',
  'twitter.com',
];

function normalizedHost(host: string | null | undefined): string {
  return (host ?? '')
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
}

function hostWithoutPort(host: string | null | undefined): string {
  return normalizedHost(host).replace(/:\d+$/, '');
}

function isLocalHost(host: string): boolean {
  return !host.includes('.') || host === '127.0.0.1';
}

/** Last two labels of a host (product.celebrityhajj.nl -> celebrityhajj.nl). Two-label public
 * suffixes such as co.uk are out of scope. */
function siteOf(host: string | null | undefined): string {
  const cleanHost = hostWithoutPort(host);
  return isLocalHost(cleanHost)
    ? cleanHost
    : cleanHost.split('.').slice(-SITE_LABEL_COUNT).join('.');
}

function isRihlaahSite(host: string): boolean {
  return isLocalHost(hostWithoutPort(host)) || RIHLAAH_SITES.includes(siteOf(host));
}

function isSamePage(input: VisitorSourceInput): boolean {
  return (
    hostWithoutPort(input.referrerHost) === hostWithoutPort(input.pageHost) &&
    (input.referrerPath ?? '') === (input.pagePath ?? '')
  );
}

function websiteSitesOf(input: VisitorSourceInput): string[] {
  const sites = input.websiteHost ? [siteOf(input.websiteHost)] : [];
  return isRihlaahSite(input.pageHost) ? sites : [...sites, siteOf(input.pageHost)];
}

function isOwnReferrer(input: VisitorSourceInput, host: string): boolean {
  return isRihlaahSite(host) || hostWithoutPort(host) === hostWithoutPort(input.pageHost);
}

function isHostOrSubdomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function isGoogleHost(host: string): boolean {
  return /(^|\.)google\.[a-z.]{2,6}$/.test(host);
}

function sourceOfUtm(utmSource: string | null): HajjVisitorSource | null {
  const utm = (utmSource ?? '').trim().toLowerCase();
  if (!utm) {
    return null;
  }
  if (utm.includes('whatsapp')) {
    return 'whatsapp';
  }
  if (utm.includes('google')) {
    return 'google';
  }
  const isSocial = SOCIAL_HOSTS.some((domain) => utm === domain.split('.')[0]);
  return isSocial ? 'social' : 'other';
}

function sourceOfExternalHost(host: string): HajjVisitorSource {
  if (host === 'wa.me' || isHostOrSubdomain(host, 'whatsapp.com')) {
    return 'whatsapp';
  }
  if (isGoogleHost(host)) {
    return 'google';
  }
  const isSocial =
    host === 't.co' || SOCIAL_HOSTS.some((domain) => isHostOrSubdomain(host, domain));
  return isSocial ? 'social' : 'other';
}

function sourceOfReferrer(input: VisitorSourceInput): HajjVisitorSource {
  const host = hostWithoutPort(input.referrerHost);
  if (!host || isSamePage(input)) {
    return 'direct';
  }
  if (websiteSitesOf(input).includes(siteOf(host))) {
    return 'website';
  }
  return isOwnReferrer(input, host) ? 'direct' : sourceOfExternalHost(host);
}

/** utm_source first, then the referrer. Empty, same page or a Rihlaah host is direct; the organization's own site is website. */
export function classifyVisitorSource(input: VisitorSourceInput): HajjVisitorSource {
  return sourceOfUtm(input.utmSource) ?? sourceOfReferrer(input);
}
