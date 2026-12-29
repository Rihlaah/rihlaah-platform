import { isPlatformLoginRow, type LoginAppRow } from './login-app';
import { canActAsOrganizer } from './platform-access';

/** Select these columns to let {@link isActiveOrganizerRow} judge a `users` row. */
export interface OrganizerRowFacts extends LoginAppRow {
  role: string[] | null;
  status: string | null;
}

/**
 * Card #818: a `users` row gives organizer rights in its company only while it is active. The role
 * alone is not enough: a login blocked in one company can still sign in through another one.
 */
export function isActiveOrganizerRow(row: OrganizerRowFacts): boolean {
  return row.status === 'active' && isPlatformLoginRow(row) && canActAsOrganizer(row.role);
}
