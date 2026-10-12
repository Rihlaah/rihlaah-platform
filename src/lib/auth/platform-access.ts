import { hasRole } from '@/lib/helpers/role-utils';

/**
 * Platform access policy — the ONE place that decides whether an account may
 * use rihlaah-platform at all.
 *
 * Card #281 (replaces the #279 temporary block): an account holding `admin`
 * — also `admin` + `organizer` — may use the platform, but only by acting as
 * the organizer of one organization through an `admin_org_sessions` grant it
 * picks at {@link ADMIN_ORG_PICKER_PATH}. Without a grant it can reach nothing
 * but the picker. Every gate (middleware, login handler, server-side session
 * guards) calls through here, so do not re-implement the rule elsewhere; the
 * grant itself is checked by `acting-context.ts` and the middleware.
 */

export const ADMIN_ORG_PICKER_PATH = '/select-organization';

/** No account is turned away outright today; kept so new reasons slot in. */
export type PlatformAccessDenialReason = never;

export type PlatformAccessDecision =
  | { allowed: true; requiresOrgGrant: false }
  | { allowed: true; requiresOrgGrant: true }
  | { allowed: false; reason: PlatformAccessDenialReason };

/**
 * Decide platform access from every role the account holds, across all of
 * its organizations (a multi-org account has one `users` row per org).
 * An account holding `admin` must act through an admin org grant.
 */
export function resolvePlatformAccess(roles: readonly string[]): PlatformAccessDecision {
  if (roles.includes('admin')) {
    return { allowed: true, requiresOrgGrant: true };
  }
  return { allowed: true, requiresOrgGrant: false };
}

/**
 * Whether a `users` row may perform organizer actions on the platform by
 * itself: it must hold `organizer` and pass the platform access policy
 * without needing an admin org grant. `admin` grants nothing here — an admin
 * acts as organizer only through the grant path (`acting-context.ts`).
 */
export function canActAsOrganizer(roles: string[] | null | undefined): boolean {
  if (!roles) {
    return false;
  }
  const access = resolvePlatformAccess(roles);
  if (!access.allowed || access.requiresOrgGrant) {
    return false;
  }
  return hasRole(roles, 'organizer');
}
