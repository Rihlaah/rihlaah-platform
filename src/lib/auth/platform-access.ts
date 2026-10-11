import { hasRole } from '@/lib/helpers/role-utils';

/**
 * Platform access policy — the ONE place that decides whether an account may
 * use rihlaah-platform at all.
 *
 * TEMPORARY (card #279): admin work moved to the separate admin app
 * (rihlaah-admin), so any account holding `admin` — also `admin` + `organizer`
 * — is denied here. A follow-up card will instead let an admin sign in and
 * pick "sign in as organizer of company X"; that card replaces only this
 * function (plus the selection UI). Every gate (middleware, login handler,
 * server-side session guards) calls through here, so do not re-implement the
 * rule elsewhere.
 */

export const ADMIN_USE_ADMIN_APP = 'admin-use-admin-app';

export type PlatformAccessDenialReason = typeof ADMIN_USE_ADMIN_APP;

export type PlatformAccessDecision =
  { allowed: true } | { allowed: false; reason: PlatformAccessDenialReason };

/**
 * Decide platform access from every role the account holds, across all of
 * its organizations (a multi-org account has one `users` row per org).
 */
export function resolvePlatformAccess(roles: readonly string[]): PlatformAccessDecision {
  if (roles.includes('admin')) {
    return { allowed: false, reason: ADMIN_USE_ADMIN_APP };
  }
  return { allowed: true };
}

/**
 * Whether a `users` row may perform organizer actions on the platform:
 * it must hold `organizer` and pass the platform access policy. `admin`
 * grants nothing here.
 */
export function canActAsOrganizer(roles: string[] | null | undefined): boolean {
  if (!roles || !resolvePlatformAccess(roles).allowed) {
    return false;
  }
  return hasRole(roles, 'organizer');
}
