import 'server-only';

import { headers } from 'next/headers';

// The per-request CSP nonce src/middleware.ts puts on the request as x-nonce.
// Next.js applies it to its own framework scripts automatically, but inline
// next/script children are injected client-side and only carry a nonce when
// one is passed explicitly — without it the nonce-based script-src blocks them.
export async function readCspNonce(): Promise<string | undefined> {
  return (await headers()).get('x-nonce') ?? undefined;
}
