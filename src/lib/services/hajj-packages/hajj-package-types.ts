import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';

// Card #765: the Nusuk packages of a Hajj season, as the organiser API answers them.

export type { HajjRoomType };

/** A trip of the organisation with `type = 'hajj'`; dates are `YYYY-MM-DD`. */
export interface HajjPackageTrip {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface HajjPackage {
  id: string;
  name: string;
  nusukPackageName: string | null;
  category: string | null;
  roomTypes: HajjRoomType[];
  tripId: string | null;
  trip: HajjPackageTrip | null;
  sortOrder: number;
  isActive: boolean;
  /** Registrations that chose this package; a package with any cannot be deleted. */
  registrationCount: number;
}

export interface HajjPackageList {
  packages: HajjPackage[];
  trips: HajjPackageTrip[];
}

/** The form as typed: every input is text, an empty trip is "not linked". */
export interface HajjPackageFormValues {
  name: string;
  nusukPackageName: string;
  category: string;
  roomTypes: HajjRoomType[];
  tripId: string;
  sortOrder: string;
}
