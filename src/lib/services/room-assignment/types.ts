export type Gender = 'male' | 'female';

export type RoomGenderType = 'Male' | 'Female' | 'Mixed';

export interface PilgrimForAssignment {
  id: string;
  booking_number: string;
  first_name: string;
  last_name: string;
  gender: Gender;
  room_type_booked: string;
  trip_id: string;
  co_bookers_together: boolean;
  /**
   * Card #865: pilgrims with the same non-null value share one hotel room. The matcher does not
   * know where the value comes from.
   */
  roommate_group: string | null;
  /** A person without a bed follows the room of the main booker. */
  is_main_booker: boolean;
}

/** `rebuild` clears the hotel first; `unplaced_only` deletes nothing and places who has no room. */
export type RoomAssignmentRunMode = 'unplaced_only' | 'rebuild';

export interface RoomDefinition {
  id: string;
  room_number: string;
  room_type: string;
  capacity: number;
  gender_type: RoomGenderType | null;
  occupants: PilgrimForAssignment[];
  /** Card #853: a room the hotel does not have yet; an equally good existing room goes first. */
  is_spare?: true;
}

export type UnitGender = Gender | 'mixed';

export interface CohesionUnit {
  booking_number: string;
  co_bookers_together: boolean;
  booked_type: string;
  gender: UnitGender;
  pilgrims: PilgrimForAssignment[];
}

export interface AssignmentResult {
  pilgrim_id: string;
  room_availability_id: string;
}

export type UnassignedReasonCode =
  | 'NO_ROOM_OF_TYPE'
  | 'NO_ROOM_FOR_GENDER'
  | 'BOOKING_EXCLUSIVITY_CONFLICT'
  | 'CAPACITY_EXHAUSTED'
  /** Card #803: a stay with an upgrade hotel, where this hotel has no room of the booked type. */
  | 'ROOM_TYPE_NOT_IN_HOTEL';

/**
 * Why the matcher left a pilgrim unplaced: a stable code plus the parameters
 * the Dutch sentence needs (see `unplaced-reasons.ts`). No display text here.
 */
export interface UnassignedReason {
  pilgrim_id: string;
  reason_code: UnassignedReasonCode;
  room_type: string;
  gender: Gender;
}

export interface RoomGenderUpdate {
  room_availability_id: string;
  gender_type: RoomGenderType | null;
}

export interface AllocationOutcome {
  assignments: AssignmentResult[];
  unassigned: UnassignedReason[];
  roomGenderUpdates: RoomGenderUpdate[];
}

/**
 * Places (beds) a bookable room type offers, keyed by room type name.
 * Sourced from `room_type_counts.places` — never derived from the name.
 */
export type RoomTypePlaces = Readonly<Record<string, number>>;

export interface AllocationInput {
  pilgrims: PilgrimForAssignment[];
  rooms: RoomDefinition[];
  roomTypePlaces: RoomTypePlaces;
}

export interface PlacementInput {
  units: CohesionUnit[];
  rooms: RoomDefinition[];
  results: AssignmentResult[];
  roomTypePlaces: RoomTypePlaces;
}

export interface RoomAssignmentOutcome {
  success: boolean;
  message?: string;
  assignedPilgrims: number;
  unassignedPilgrims: string[];
  unassignedPilgrimsWithReasons: UnassignedReason[];
  rooms: string[];
  errors: string[];
}
