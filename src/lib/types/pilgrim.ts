export interface Pilgrim {
  id: string;
  auth_user_id?: string;
  organization_id: string;

  first_name: string;
  last_name: string;
  date_of_birth: string;
  nationality: string;
  gender: 'male' | 'female';
  preferred_language: string;
  profile_photo_url?: string;

  email: string;
  mobile: string;
  country_code: string;
  address: string;
  postal_code: string;
  city: string;

  emergency_contact_relationship: string;
  emergency_contact_name: string;
  emergency_contact_mobile: string;

  passport_number: string;
  passport_expiry_date: string;
  /** @deprecated Legacy per-pilgrim visa field; replaced by pilgrim_visas + trip_pilgrims.visa_status (card #294 removes it). */
  visa_status?: 'Valid' | 'Expired' | 'Requested' | 'To request';
  /** @deprecated Legacy per-pilgrim visa field; replaced by pilgrim_visas + trip_pilgrims.visa_status (card #294 removes it). */
  visa_expiry_date?: string;

  medical_conditions?: string;
  wheelchair?: boolean;

  registration_date: string;
  last_interaction_date?: string;
  preferred_contact_method?: string;

  document_verification_status: 'Complete' | 'Incomplete';
  app_version: string;

  room_type_booked?: '1-persoons' | '2-persoons' | '3-persoons' | '4-persoons' | null;

  created_at: string;
  updated_at: string;
}

export interface PilgrimForRoomAssignment extends Pilgrim {
  booking_number?: string;
  co_bookers_together?: boolean;
  room_type_booked?: '1-persoons' | '2-persoons' | '3-persoons' | '4-persoons';
}

export interface PilgrimWithGroup extends Pilgrim {
  group_name?: string | null;
}
