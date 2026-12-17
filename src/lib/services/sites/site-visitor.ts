import { isIP } from 'node:net';

// Card #756 (CONTRACT §4): the site server names the visitor's IP in
// X-Rihlaah-Visitor-IP. It is read only after the key is valid and only for
// per-site rate limits; a missing or malformed value falls back to the site.

export const VISITOR_IP_HEADER = 'x-rihlaah-visitor-ip';

const MAX_IP_LENGTH = 45;

export function visitorIdentityOf(headers: Headers, siteId: string): string {
  const raw = (headers.get(VISITOR_IP_HEADER) ?? '').trim();
  if (raw.length > 0 && raw.length <= MAX_IP_LENGTH && isIP(raw) !== 0) {
    return raw;
  }
  return `site:${siteId}`;
}
