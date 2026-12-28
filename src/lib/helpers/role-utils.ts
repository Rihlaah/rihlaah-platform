/**
 * Role utility functions for working with role arrays
 * After Fase C migration, role is an array instead of a single string
 */

/**
 * Check if user has a specific role (array contains role)
 */
export function hasRole(userRole: string[] | null | undefined, requiredRole: string): boolean {
  if (!userRole || userRole.length === 0) {
    return false;
  }
  return userRole.includes(requiredRole);
}

/**
 * Check if user has any of the required roles (OR logic)
 */
export function hasAnyRole(
  userRole: string[] | null | undefined,
  requiredRoles: string[],
): boolean {
  if (!userRole || userRole.length === 0) {
    return false;
  }
  return requiredRoles.some((role) => userRole.includes(role));
}

/**
 * Check if user has all of the required roles (AND logic)
 */
export function hasAllRoles(
  userRole: string[] | null | undefined,
  requiredRoles: string[],
): boolean {
  if (!userRole || userRole.length === 0) {
    return false;
  }
  return requiredRoles.every((role) => userRole.includes(role));
}

/**
 * Get primary role (first role in array, or null)
 * Used for routing and display purposes
 */
export function getPrimaryRole(userRole: string[] | null | undefined): string | null {
  if (!userRole || userRole.length === 0) {
    return null;
  }
  return userRole[0];
}

/**
 * Check if user has exactly one role
 */
export function hasSingleRole(userRole: string[] | null | undefined): boolean {
  if (!userRole) {
    return false;
  }
  return userRole.length === 1;
}

/**
 * Check if user has multiple roles
 */
export function hasMultipleRoles(userRole: string[] | null | undefined): boolean {
  if (!userRole) {
    return false;
  }
  return userRole.length > 1;
}

/**
 * "Mobiele organisator" (card #817): works in the mobile app only and has no
 * platform access or right of any kind.
 */
export const APP_ORGANIZER_ROLE = 'app_organizer';

/**
 * Roles that never act on the web platform:
 * - `guide` has no web dashboard — it is mobile-app only.
 * - `app_organizer` is mobile-app only as well.
 * - `admin` works in the separate admin app (rihlaah-admin, card #279). Whether
 *   an account holding `admin` may use the platform at all is decided by
 *   `resolvePlatformAccess` in `src/lib/auth/platform-access.ts`.
 */
export const PLATFORM_BLOCKED_ROLES: readonly string[] = ['admin', 'guide', APP_ORGANIZER_ROLE];

/**
 * Filter out roles that are not accessible from the web platform.
 * Use everywhere the web UI picks a role to display or route to.
 */
export function filterWebAccessibleRoles(roles: string[]): string[] {
  return roles.filter((role) => !PLATFORM_BLOCKED_ROLES.includes(role));
}

/** Roles a dashboard role switcher may offer. */
export function filterAssignableRoles(roles: string[]): string[] {
  return roles.filter((role) => role !== 'admin' && role !== APP_ORGANIZER_ROLE);
}

/** A `users` row that only exists for the app organizer role, as far as the web goes. */
export function isAppOrganizerOnly(roles: string[]): boolean {
  return roles.includes(APP_ORGANIZER_ROLE) && filterWebAccessibleRoles(roles).length === 0;
}

/**
 * The role a row lands on without a stored choice. Null when the row has no
 * dashboard at all: an app organizer must never fall back to the pilgrim one.
 */
export function resolveDefaultWebRole(roles: string[]): string | null {
  if (isAppOrganizerOnly(roles)) {
    return null;
  }
  return getPrimaryRole(filterWebAccessibleRoles(roles)) ?? 'pilgrim';
}
