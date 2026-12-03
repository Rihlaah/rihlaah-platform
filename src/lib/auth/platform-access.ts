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

/**
 * Card #186: a `marketer` (marketing partner of one organization) may use only
 * the booking analytics page of that organization, read-only. The middleware
 * keeps such an account on {@link MARKETER_HOME_PATH}; the data is scoped by
 * RLS and the `get_booking_analytics_*` RPCs.
 */
export const MARKETER_ROLE = 'marketer';
export const MARKETER_HOME_PATH = '/dashboard/organisator/boekingen/analytics';

/**
 * Card #587 (F14): the roles that work on the platform. `admin` only through
 * the org-grant flow above, `marketer` only read-only on analytics. A login
 * whose active rows hold none of these (guide-only, pilgrim-only) is refused
 * by the proxy, not only by the login form.
 */
export const WEB_ROLES: readonly string[] = ['organizer', MARKETER_ROLE, 'admin'];

/** Whether any of the given roles (taken from active rows) works on the platform. */
export function holdsWebRole(activeRoles: readonly string[]): boolean {
  return activeRoles.some((role) => WEB_ROLES.includes(role));
}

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

/**
 * Whether the account may only see the booking analytics page: it holds
 * `marketer` and neither `organizer` nor `admin` on any of its rows. An
 * account that is also an organizer elsewhere keeps its organizer access; the
 * database still gives its marketer rows nothing but analytics.
 */
export function isAnalyticsOnlyAccount(roles: readonly string[]): boolean {
  return roles.includes(MARKETER_ROLE) && !roles.includes('organizer') && !roles.includes('admin');
}

/** Whether `pathname` is the booking analytics page an analytics-only account may open. */
export function isAnalyticsOnlyPath(pathname: string): boolean {
  return pathname === MARKETER_HOME_PATH || pathname === `${MARKETER_HOME_PATH}/`;
}
