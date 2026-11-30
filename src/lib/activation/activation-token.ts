import { createHash, randomBytes } from 'node:crypto';

// Raw activation tokens and their stored digest (card #618). Same shape as the
// backend's _shared/account-activation/activation-token.ts (card #616): 32
// random bytes as unpadded base64url (43 characters) in the mail link, and
// only the lower-case SHA-256 hex digest in account_activation_tokens, so a
// database leak cannot be replayed as a link. Server-only (node:crypto).

const ACTIVATION_TOKEN_BYTES = 32;
const ACTIVATION_PATH = '/activeren';

/** A fresh, URL-safe raw token with 256 bits of entropy. */
export function generateRawActivationToken(): string {
  return randomBytes(ACTIVATION_TOKEN_BYTES).toString('base64url');
}

/** Lower-case SHA-256 hex digest, the value stored in token_hash. */
export function hashActivationToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

/** <site URL>/activeren?token=<raw>, the link the activation mails carry. */
export function buildActivationLink(siteUrl: string, rawToken: string): string {
  const url = new URL(`${siteUrl.replace(/\/+$/, '')}${ACTIVATION_PATH}`);
  url.searchParams.set('token', rawToken);
  return url.toString();
}
