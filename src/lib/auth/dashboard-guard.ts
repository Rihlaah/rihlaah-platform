import type { AuthChangeEvent } from '@supabase/supabase-js';

/**
 * Client-side auth-guard decisions for the dashboard pages.
 *
 * These pages are already protected server-side by `src/middleware.ts` — an
 * unauthenticated request never reaches them. The client guards are a second
 * gate, so they must only act on *authoritative* signals. Acting on a
 * "not resolved yet" signal is what bounced signed-in organizers to /login
 * on back-navigation (Trello #108).
 */

/**
 * supabase-js replays its auth state machine on every client mount. The first
 * event is always `INITIAL_SESSION`, and it is emitted with `session === null`
 * while the session is still being restored from storage. A remount triggered
 * by browser Back therefore sees a null session for a tick.
 *
 * Only an explicit sign-out is authoritative; every other event (including a
 * null-session `INITIAL_SESSION` or a `TOKEN_REFRESHED` hiccup) must be
 * ignored and left to the middleware.
 */
export function isSignedOutAuthEvent(event: AuthChangeEvent): boolean {
  return event === 'SIGNED_OUT';
}

/** Where a dashboard page should send the current visitor, if anywhere. */
export type DashboardGuardRedirect = '/login' | '/dashboard' | null;

export interface DashboardGuardState {
  /** The current-user query has not resolved yet. */
  isPending: boolean;
  /** The current-user query failed — a transient result, not proof of sign-out. */
  isError: boolean;
  /** Resolved user row, or `null` when there is definitively no signed-in user. */
  user: unknown;
  /**
   * Whether the resolved user may view this page. Pages that gate on a role
   * pass their own check; pages that only require a signed-in user omit it.
   */
  hasRequiredRole?: boolean;
}

export function resolveDashboardGuardRedirect({
  isPending,
  isError,
  user,
  hasRequiredRole = true,
}: DashboardGuardState): DashboardGuardRedirect {
  if (isPending || isError) {
    return null;
  }
  if (!user) {
    return '/login';
  }
  return hasRequiredRole ? null : '/dashboard';
}

/** Outcome of an awaited `supabase.auth.getUser()` call. */
export interface AuthUserLookup {
  /** The auth user the lookup returned, if any. */
  user: unknown;
  /** The error the lookup returned, if any. */
  error: unknown;
}

/**
 * Where an `await supabase.auth.getUser()` result should send the visitor.
 *
 * A failed lookup (offline, 5xx from GoTrue) resolves to a null user just like
 * a real sign-out does, so it must not be treated as one — the middleware owns
 * the authoritative gate.
 */
export function resolveAuthLookupRedirect({ user, error }: AuthUserLookup): '/login' | null {
  if (error) {
    return null;
  }
  return user ? null : '/login';
}
