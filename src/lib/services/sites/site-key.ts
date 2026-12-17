import { createHash } from 'node:crypto';

// Card #756 (CONTRACT §3): a site key is `rsk_` + 43 base64url characters
// (32 random bytes). Only its SHA-256 hex is stored; the plaintext is never
// logged, stored or put in an answer.

export const SITE_KEY_PATTERN = /^rsk_[A-Za-z0-9_-]{43}$/;

const BEARER_PATTERN = /^Bearer[ ]+(\S+)$/i;

/** The well-formed site key of an Authorization header, or null. */
export function readSiteKey(authorization: string | null): string | null {
  const match = BEARER_PATTERN.exec((authorization ?? '').trim());
  const candidate = match?.[1] ?? '';
  return SITE_KEY_PATTERN.test(candidate) ? candidate : null;
}

/** Lowercase hex SHA-256 of the full key string (UTF-8), as stored in key_hash. */
export function hashSiteKey(siteKey: string): string {
  return createHash('sha256').update(siteKey, 'utf8').digest('hex');
}
