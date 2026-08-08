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

/** Where an organizer-only page should send the current visitor, if anywhere. */
export type OrganizerGuardRedirect = '/login' | '/dashboard' | null;

export interface OrganizerGuardState {
  /** The current-user query has not resolved yet. */
  isPending: boolean;
  /** The current-user query failed — a transient result, not proof of sign-out. */
  isError: boolean;
  /** Resolved user row, or `null` when there is definitively no signed-in user. */
  user: unknown;
  /** Whether that user carries the `organizer` role. */
  isOrganizer: boolean;
}

export function resolveOrganizerGuardRedirect(state: OrganizerGuardState): OrganizerGuardRedirect {
  if (state.isPending || state.isError) {
    return null;
  }
  if (!state.user) {
    return '/login';
  }
  if (!state.isOrganizer) {
    return '/dashboard';
  }
  return null;
}
