const MILLISECONDS_PER_SECOND = 1000;

interface AuthMethodEntry {
  timestamp?: unknown;
}

function decodeJwtPayload(accessToken: string): Record<string, unknown> | null {
  const payload = accessToken.split('.')[1];
  if (!payload) {
    return null;
  }
  try {
    const json = Buffer.from(payload, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function timestampOf(entry: unknown): number | null {
  const { timestamp } = (entry ?? {}) as AuthMethodEntry;
  return typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp > 0
    ? timestamp
    : null;
}

/**
 * When the session was first signed in, in epoch ms: the earliest `timestamp`
 * of the JWT's `amr` claim. GoTrue keeps `amr` across token refreshes, so it
 * is the time the first factor was used. `null` when the token has no
 * timestamps (the caller then treats the session as new rather than breaking it).
 *
 * The token is only decoded, not verified: call this after the user was
 * validated with `getUser()`.
 */
export function signInTimeOfAccessToken(accessToken: string | null | undefined): number | null {
  const amr = accessToken ? decodeJwtPayload(accessToken)?.amr : null;
  if (!Array.isArray(amr)) {
    return null;
  }
  const timestamps = amr.map(timestampOf).filter((value): value is number => value !== null);
  return timestamps.length > 0 ? Math.min(...timestamps) * MILLISECONDS_PER_SECOND : null;
}
