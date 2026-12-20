// ZAP baseline rule 10098: Vercel serves prerendered pages and /_next/static
// output with `Access-Control-Allow-Origin: *`. Nothing reads this app
// cross-origin (the partner proxies forward /_next on their own host), and
// `headers()` can only set a header, not remove it, so the header is pinned to
// the requesting host instead of the wildcard.
//
// The site API (`/api/sites/*`, docs/api/sites-v1.md) is the exception: client
// websites call it server-to-server, so it must send no CORS header at all.
// The negative lookahead keeps it out of this rule; the API is dynamic, so
// Vercel adds no wildcard of its own there.

const SITE_API_EXCLUDED_SOURCE = '/((?!api/sites(?:/|$)).*)';

export interface HostPinnedCorsHeaderRule {
  source: string;
  has: { type: 'host'; value: string }[];
  headers: { key: string; value: string }[];
}

/** The `next.config.ts` headers() rule that pins CORS to the requesting host. */
export function hostPinnedCorsHeaderRule(): HostPinnedCorsHeaderRule {
  return {
    source: SITE_API_EXCLUDED_SOURCE,
    has: [{ type: 'host', value: '(?<host>.*)' }],
    headers: [{ key: 'Access-Control-Allow-Origin', value: 'https://:host' }],
  };
}
