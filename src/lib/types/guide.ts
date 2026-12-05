export interface Guide {
  id: string;
  organization_id: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  group_id?: string;

  date_of_birth?: string;
  nationality?: string;
  gender?: 'male' | 'female' | 'other';
  preferred_language?: string;

  address?: string;
  postal_code?: string;
  city?: string;

  emergency_contact_relationship?: string;
  emergency_contact_name?: string;
  emergency_contact_mobile?: string;

  passport_number?: string;
  passport_expiry_date?: string;
  visa_status?: string;
  visa_expiry_date?: string;

  medical_conditions?: string;
  wheelchair?: boolean;

  profile_photo_url?: string;

  app_version?: string | null;
  document_verification_status?: 'pending' | 'complete' | 'rejected';

  created_at: string;
  updated_at: string;
  created_by?: string;
}

export interface GuideFormData {
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  status: string;
  profile_photo_url?: string;

  date_of_birth?: string;
  nationality?: string;
  gender?: string;
  preferred_language?: string;

  address?: string;
  postal_code?: string;
  city?: string;

  emergency_contact_relationship?: string;
  emergency_contact_name?: string;
  emergency_contact_mobile?: string;

  passport_number?: string;
  passport_expiry_date?: string;
  visa_status?: string;
  visa_expiry_date?: string;

  medical_conditions?: string;
  wheelchair?: boolean;
}

export interface GuideDocument {
  id: string;
  guide_id: string;
  document_name: string;
  document_url: string;
  document_type?: string;
  upload_date: string;
  created_at: string;
  updated_at: string;
}

export interface GuideTravel {
  id: string;
  guide_id: string;
  travel_name: string;
  travel_date: string;
  travel_status: 'planned' | 'on_trip' | 'completed' | 'cancelled' | 'archived';
  created_at: string;
  updated_at: string;
}
