import 'server-only';

import { headers } from 'next/headers';

const NONCE_SOURCE_PATTERN = /'nonce-([^']+)'/;

// Same source Next.js uses to stamp its own framework scripts: the
// Content-Security-Policy request header src/middleware.ts sets. The x-nonce
// request header does not survive the booking-host rewrite, this one does.
export function nonceFromContentSecurityPolicy(policy: string | null): string | undefined {
  return policy?.match(NONCE_SOURCE_PATTERN)?.[1];
}

// Inline next/script children are injected client-side and only carry a nonce
// when one is passed explicitly — without it the nonce-based script-src
// blocks them.
export async function readCspNonce(): Promise<string | undefined> {
  return nonceFromContentSecurityPolicy((await headers()).get('content-security-policy'));
}
