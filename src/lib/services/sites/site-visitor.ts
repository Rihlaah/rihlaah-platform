import { isIP } from 'node:net';

// Card #756 (CONTRACT §4): the site server names the visitor's IP in
// X-Rihlaah-Visitor-IP. It is read only after the key is valid and only for
// per-site rate limits; a missing or malformed value falls back to the site.

export const VISITOR_IP_HEADER = 'x-rihlaah-visitor-ip';

// The characters the edge functions accept: an IPv6 zone id (`%eth0`) would be ignored there and
// the visitor would share the limit of our server.
const IP_PATTERN = /^[0-9A-Fa-f:.]{2,45}$/;

/** The visitor's address, or null when the site sent none that can be used. */
export function visitorIpOf(headers: Headers): string | null {
  const raw = (headers.get(VISITOR_IP_HEADER) ?? '').trim();
  return IP_PATTERN.test(raw) && isIP(raw) !== 0 ? raw : null;
}

export function visitorIdentityOf(headers: Headers, siteId: string): string {
  return visitorIpOf(headers) ?? `site:${siteId}`;
}
