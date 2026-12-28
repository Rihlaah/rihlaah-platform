import { createHmac } from 'node:crypto';

import { visitorIpOf } from '@/lib/services/sites/site-visitor';

import { redactText } from './redact';

const COPIED_HEADERS = [
  'content-type',
  'content-length',
  'user-agent',
  'origin',
  'accept-language',
  'x-forwarded-host',
];
const DRAFT_TOKEN_HEADER = 'x-draft-token';
const SITE_API_PREFIX = '/api/sites/';
const ISO_DAY_LENGTH = 10;

function withoutQuery(referer: string): string {
  return referer.split(/[?#]/)[0];
}

/** Allow-list only: no cookie, authorization or IP header is ever copied. */
export function allowedHeaders(headers: Headers): Record<string, string> {
  const copied: Record<string, string> = {};
  for (const name of COPIED_HEADERS) {
    const value = headers.get(name);
    if (value !== null) {
      copied[name] = redactText(value);
    }
  }
  const referer = headers.get('referer');
  if (referer !== null) {
    copied.referer = withoutQuery(referer);
  }
  copied[DRAFT_TOKEN_HEADER] = headers.get(DRAFT_TOKEN_HEADER) ? 'present' : 'missing';
  return copied;
}

export function hostOf(headers: Headers): string | null {
  // Several proxies in a row make a list: the first is the address the visitor used.
  const forwarded = headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  return forwarded || headers.get('host');
}

/** A site's server calls for its visitor and names the address; elsewhere Vercel does. */
function visitorAddressOf(headers: Headers, route: string): string | null {
  const named = route.startsWith(SITE_API_PREFIX) ? visitorIpOf(headers) : null;
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return named ?? (forwarded || headers.get('x-real-ip'));
}

/** HMAC of day, address and browser: counts distinct visitors without keeping an address. */
export function visitorHashOf(headers: Headers, route: string, occurredAt: string): string | null {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const address = visitorAddressOf(headers, route);
  if (!secret || !address) {
    return null;
  }
  const day = occurredAt.slice(0, ISO_DAY_LENGTH);
  const visitor = [day, address, headers.get('user-agent') ?? ''].join('|');
  return createHmac('sha256', secret).update(visitor).digest('hex');
}
