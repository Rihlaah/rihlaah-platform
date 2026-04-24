export interface PilgrimForAssignment {
  id: string;
  booking_number: string;
  first_name: string;
  last_name: string;
  gender: 'man' | 'vrouw';
  room_type_booked: string;
  trip_id: string;
}

export interface RoomDefinition {
  id: string;
  room_number: string;
  room_type: string;
  capacity: number;
  gender_lock: 'man' | 'vrouw' | 'mixed' | null;
  is_locked: boolean;
  occupants: string[];
}

export interface BookingGroup {
  booking_number: string;
  pilgrims: PilgrimForAssignment[];
  gender_composition: 'man' | 'vrouw' | 'mixed';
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
