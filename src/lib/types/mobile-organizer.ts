/** A "mobiele organisator" (card #817) as the team page lists it. */
export interface MobileOrganizer {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  status: 'active' | 'inactive' | 'pending';
  activated: boolean;
  /** Other roles on the same row; a block counts for them too. */
  otherRoles: string[];
}
