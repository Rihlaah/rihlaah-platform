import type { UnassignedReason } from './types';

/** Card #866: one automatic run for all hotels of a trip. Shared by the server and the dialogs. */

/** A hotel of the trip, as the question before a run names it. */
export interface TripRunHotel {
  accommodationId: string;
  hotelName: string;
  /** False without kamerbeschikbaarheid: a run skips the hotel. */
  hasAvailability: boolean;
  /** Somebody already has a room here; always false for a hotel that is skipped. */
  hasAssignments: boolean;
}

/** Somebody a complete new run leaves in another hotel than booked. */
export interface TripRunKeptPilgrim {
  pilgrimId: string;
  name: string;
  bookedHotelName: string;
  hotelName: string;
  roomNumber: string | null;
}

export interface TripRunOverview {
  /** In the order of the run: the earliest check-in first. */
  hotels: TripRunHotel[];
  kept: TripRunKeptPilgrim[];
}

export type HotelRunStatus = 'assigned' | 'skipped_no_availability' | 'failed';

export interface HotelRunResult {
  accommodationId: string;
  hotelName: string;
  status: HotelRunStatus;
  /** Pilgrims this run gave a room in this hotel. */
  assigned: number;
  unplaced: UnassignedReason[];
  /** Only on a failed hotel whose old assignment could not be put back. */
  restoreFailed?: true;
}

export interface TripRunOutcome {
  /** False when the run was refused or when a hotel failed. */
  success: boolean;
  hotels: HotelRunResult[];
  /** Why the run was refused; a failed hotel says so in its own result. */
  errors: string[];
}
