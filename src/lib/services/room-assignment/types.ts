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
}

export interface RoomDefinition {
  id: string;
  room_number: string;
  room_type: string;
  capacity: number;
  gender_type: RoomGenderType | null;
  occupants: PilgrimForAssignment[];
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
  | 'GENDER_LOCK_CONFLICT'
  | 'BOOKING_EXCLUSIVITY_CONFLICT'
  | 'CAPACITY_EXHAUSTED';

export interface UnassignedReason {
  pilgrim_id: string;
  reason_code: UnassignedReasonCode;
  message: string;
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
