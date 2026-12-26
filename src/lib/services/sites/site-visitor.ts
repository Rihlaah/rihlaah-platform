import { isIP } from 'node:net';

// Card #756 (CONTRACT §4): the site server names the visitor's IP in
// X-Rihlaah-Visitor-IP. It is read only after the key is valid and only for
// per-site rate limits; a missing or malformed value falls back to the site.

export const VISITOR_IP_HEADER = 'x-rihlaah-visitor-ip';

// The characters the edge functions accept: an IPv6 zone id (`%eth0`) would be ignored there and
// the visitor would share the limit of our server.
const IP_PATTERN = /^[0-9A-Fa-f:.]{2,45}$/;

// ::ffff:a.b.c.d as the URL parser writes it.
const IPV4_MAPPED = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/;
const IPV6 = 6;
const HEX = 16;
const BITS_PER_BYTE = 8;
const BYTE = 0xff;

function ipv4Of(...halves: string[]): string {
  return halves
    .map((half) => parseInt(half, HEX))
    .flatMap((half) => [half >> BITS_PER_BYTE, half & BYTE])
    .join('.');
}

/** One spelling per address, as the edge functions count it: one visitor is one limit. */
function canonicalIp(address: string): string {
  if (isIP(address) !== IPV6) {
    return address;
  }
  const compressed = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const mapped = IPV4_MAPPED.exec(compressed);
  return mapped ? ipv4Of(mapped[1], mapped[2]) : compressed;
}

/** The visitor's address in one spelling, or null when the site sent none that can be used. */
export function visitorIpOf(headers: Headers): string | null {
  const raw = (headers.get(VISITOR_IP_HEADER) ?? '').trim();
  return IP_PATTERN.test(raw) && isIP(raw) !== 0 ? canonicalIp(raw) : null;
}

export function visitorIdentityOf(headers: Headers, siteId: string): string {
  return visitorIpOf(headers) ?? `site:${siteId}`;
}
