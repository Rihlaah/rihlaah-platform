import type { HajjVisitorSource } from './hajj-event-types';

// Card #687: where a visitor came from, decided once per session. Pure: the browser reads
// (utm_source, referrer, own host) live in session-source.ts.

export interface VisitorSourceInput {
  utmSource: string | null;
  referrerHost: string | null;
  // Hosts of this page itself (and of the organization's own website when known).
  ownHosts: string[];
  websiteHost?: string | null;
}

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

function sourceOfReferrer(input: VisitorSourceInput): HajjVisitorSource {
  const host = normalizedHost(input.referrerHost);
  if (!host) {
    return 'direct';
  }
  const ownHosts = input.ownHosts.map(normalizedHost);
  if (ownHosts.includes(host)) {
    return 'direct';
  }
  if (host === 'wa.me' || isHostOrSubdomain(host, 'whatsapp.com')) {
    return 'whatsapp';
  }
  if (isGoogleHost(host)) {
    return 'google';
  }
  if (host === 't.co' || SOCIAL_HOSTS.some((domain) => isHostOrSubdomain(host, domain))) {
    return 'social';
  }
  const website = normalizedHost(input.websiteHost);
  return website && host === website ? 'website' : 'other';
}

/** utm_source first, then the referrer host. An empty referrer or our own host is direct. */
export function classifyVisitorSource(input: VisitorSourceInput): HajjVisitorSource {
  return sourceOfUtm(input.utmSource) ?? sourceOfReferrer(input);
}
