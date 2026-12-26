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

const activationPageOf = (base: string): URL =>
  new URL(`${base.replace(/\/+$/, '')}${ACTIVATION_PATH}`);

/** <site URL>/activeren?token=<raw>, the link in the activation mail of a Rihlaah login. */
export function buildActivationLink(siteUrl: string, rawToken: string): string {
  const url = activationPageOf(siteUrl);
  url.searchParams.set('token', rawToken);
  return url.toString();
}

/**
 * <account pages>/activeren#token=<raw>, for a login of a company's own app (card #819). The page is
 * on the client's website: a fragment never reaches its server, so not its request logs either.
 */
export function buildAppActivationLink(accountPagesUrl: string, rawToken: string): string {
  const url = activationPageOf(accountPagesUrl);
  url.hash = new URLSearchParams({ token: rawToken }).toString();
  return url.toString();
}
