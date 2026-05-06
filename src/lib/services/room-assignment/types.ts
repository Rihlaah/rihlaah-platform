export interface PilgrimForAssignment {
  id: string;
  booking_number: string;
  first_name: string;
  last_name: string;
  gender: 'male' | 'female';
  room_type_booked: string;
  trip_id: string;
}

export interface RoomDefinition {
  id: string;
  room_number: string;
  room_type: string;
  capacity: number;
  gender_lock: 'male' | 'female' | 'mixed' | null;
  is_locked: boolean;
  occupants: string[];
}

export interface BookingGroup {
  booking_number: string;
  pilgrims: PilgrimForAssignment[];
  gender_composition: 'male' | 'female' | 'mixed';
  original_size: number;
}

export interface AssignmentResult {
  pilgrim_id: string;
  room_availability_id: string;
}

export interface RoomAssignmentOutcome {
  success: boolean;
  message?: string;
  assignedPilgrims: number;
  unassignedPilgrims: string[];
  unassignedPilgrimsWithReasons: string[];
  rooms: string[];
  errors: string[];
}
