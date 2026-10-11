import { resolvePlatformAccess } from './platform-access';

export interface HashRecoveryTokens {
  accessToken: string;
  refreshToken: string;
}

export type RecoverySessionStrategy =
  { kind: 'hash'; tokens: HashRecoveryTokens } | { kind: 'code'; code: string } | { kind: 'none' };

/**
 * Parses recovery tokens out of a URL hash fragment such as
 * "#access_token=...&refresh_token=...&type=recovery".
 * Returns null when the fragment is empty or either token is missing.
 */
export function parseHashRecoveryTokens(hash: string): HashRecoveryTokens | null {
  if (!hash || !hash.includes('access_token')) {
    return null;
  }

  const normalizedHash = hash.startsWith('#') ? hash.substring(1) : hash;
  const params = new URLSearchParams(normalizedHash);
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');

  if (!accessToken || !refreshToken) {
    return null;
  }

  return { accessToken, refreshToken };
}

/**
 * Parses a PKCE recovery `code` out of a URL query string such as "?code=abc".
 * Returns null when the query is empty or the code is missing/blank.
 */
export function parseRecoveryCode(search: string): string | null {
  if (!search) {
    return null;
  }

  const normalizedSearch = search.startsWith('?') ? search.substring(1) : search;
  const code = new URLSearchParams(normalizedSearch).get('code');

  return code && code.length > 0 ? code : null;
}

/**
 * Decides how to establish the recovery session purely from the URL. Any
 * pre-existing browser session is deliberately ignored here so that a stale
 * session from another account cannot hijack the password update. Hash tokens
 * take priority over a `?code=` param; when neither is present the caller falls
 * back to the existing session / auth-state listener.
 */
export function decideRecoverySessionStrategy(input: {
  hash: string;
  search: string;
}): RecoverySessionStrategy {
  const tokens = parseHashRecoveryTokens(input.hash);
  if (tokens) {
    return { kind: 'hash', tokens };
  }

  const code = parseRecoveryCode(input.search);
  if (code) {
    return { kind: 'code', code };
  }

  return { kind: 'none' };
}

interface RecoverySessionResult {
  data: { session: unknown };
  error: unknown;
}

/**
 * Minimal auth-client surface needed to establish a recovery session. Kept
 * narrow (and injected) so the session-establishment decision is testable
 * without the real Supabase client.
 */
export interface RecoveryAuthClient {
  setSession(credentials: {
    access_token: string;
    refresh_token: string;
  }): Promise<RecoverySessionResult>;
  exchangeCodeForSession(authCode: string): Promise<RecoverySessionResult>;
}

/**
 * Applies the chosen strategy against the auth client, returning whether a
 * session was successfully established. A `none` strategy establishes nothing.
 */
export async function establishRecoverySession(
  client: RecoveryAuthClient,
  strategy: RecoverySessionStrategy,
): Promise<boolean> {
  if (strategy.kind === 'hash') {
    const { data, error } = await client.setSession({
      access_token: strategy.tokens.accessToken,
      refresh_token: strategy.tokens.refreshToken,
    });
    return !error && !!data.session;
  }

  if (strategy.kind === 'code') {
    const { data, error } = await client.exchangeCodeForSession(strategy.code);
    return !error && !!data.session;
  }

  return false;
}

export type SuccessCopyVariant = 'app' | 'dashboard' | 'neutral';

/**
 * Maps a user's roles to which post-reset success message to show:
 * - `app`: guide/pilgrim -> finish signing in from the mobile app
 * - `dashboard`: organizer -> being redirected to the web dashboard
 * - `neutral`: unknown/empty roles, or an account the platform turns away
 *   (admin, card #279) -> can now log in with the new password (avoids
 *   promising a dashboard redirect that never happens).
 */
export function resolveSuccessCopyVariant(roles: string[] | null): SuccessCopyVariant {
  if (roles?.some((role) => role === 'guide' || role === 'pilgrim')) {
    return 'app';
  }

  if (roles && resolvePlatformAccess(roles).allowed && roles.includes('organizer')) {
    return 'dashboard';
  }

  return 'neutral';
}

/**
 * Whether an auth-state-change event should mark the reset session valid.
 * Only genuinely recovery-relevant events qualify: PASSWORD_RECOVERY (the
 * recovery link was consumed) and SIGNED_IN (e.g. supabase-js's auto
 * detectSessionInUrl won the `?code=` exchange). Crucially, INITIAL_SESSION
 * must NOT qualify — it fires with any pre-existing (possibly wrong-account)
 * session and would let a stale session hijack the password update.
 */
export function shouldValidateFromAuthEvent(event: string): boolean {
  return event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN';
}
