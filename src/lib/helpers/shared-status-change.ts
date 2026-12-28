import { APP_ORGANIZER_ROLE, hasRole } from './role-utils';

/**
 * Card #817: the status of a `users` row counts for every role on it. Before a
 * begeleider or pilgrim is (un)blocked, the organizer is told when the mobile
 * organizer role goes with it. False means: leave the status as it is.
 */
export function confirmSharedStatusChange(
  roles: string[] | null | undefined,
  question: string,
): boolean {
  return !hasRole(roles, APP_ORGANIZER_ROLE) || confirm(question);
}
