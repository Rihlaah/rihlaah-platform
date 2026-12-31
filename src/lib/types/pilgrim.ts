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
  /** Card #735: language codes, first = main; [] = not asked yet. */
  spoken_languages?: string[] | null;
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

  medical_conditions?: string;
  wheelchair?: boolean;

  registration_date: string;
  last_interaction_date?: string;
  preferred_contact_method?: string;

  document_verification_status: 'Complete' | 'Incomplete';
  app_version?: string | null;
  /** Card #869: works for the organization; the server sets it when the person is created. */
  is_staff?: boolean;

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
  /** Card #636: trip_pilgrims.booking_pilgrim_id; null/absent = on the trip without a booking. */
  booking_pilgrim_id?: string | null;
  /** Card #636: number of the booking the pilgrim is on the trip through. */
  booking_number?: string | null;
  /** Card #636: id of that booking, for the link to its detail page. */
  booking_id?: string | null;
}
