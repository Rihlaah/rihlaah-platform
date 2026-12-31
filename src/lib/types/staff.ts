/** Card #869: the roles on the "Medewerkers" page. */
export const STAFF_ROLES = ['guide', 'pilgrim'] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(value);
}
