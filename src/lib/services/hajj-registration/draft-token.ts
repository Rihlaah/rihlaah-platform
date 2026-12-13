import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// Card #683: a draft token is 24 random bytes as 48 hex characters. Only its SHA-256 is stored
// (hajj_registration_drafts.token_hash); the visitor's browser keeps the token itself.

const TOKEN_BYTES = 24;
const HOURS_VALID = 24;
const SECONDS_PER_HOUR = 3600;
const MILLISECONDS_PER_HOUR = SECONDS_PER_HOUR * 1000;

export const HAJJ_DRAFT_TOKEN_PATTERN = /^[0-9a-f]{48}$/;

export function hashDraftToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createDraftToken(): { token: string; tokenHash: string } {
  const token = randomBytes(TOKEN_BYTES).toString('hex');
  return { token, tokenHash: hashDraftToken(token) };
}

export function draftExpiryFrom(now: Date): string {
  return new Date(now.getTime() + HOURS_VALID * MILLISECONDS_PER_HOUR).toISOString();
}

/** Constant-time comparison of a presented token with the stored hash. */
export function matchesDraftToken(token: string, tokenHash: string): boolean {
  if (!HAJJ_DRAFT_TOKEN_PATTERN.test(token)) {
    return false;
  }
  const presented = Buffer.from(hashDraftToken(token), 'hex');
  const stored = Buffer.from(tokenHash, 'hex');
  return presented.length === stored.length && timingSafeEqual(presented, stored);
}
