export interface Organization {
  id: string;
  company_name: string;
  address: string;
  email: string;
  postal_code: string;
  phone: string;
  city: string;
  mobile: string;
  status: 'active' | 'inactive' | 'pending';

  contact_first_name: string;
  contact_last_name: string;
  contact_mobile: string;
  contact_email: string;

  iban: string;
  vat_number: string;
  billing_email: string;
  coc_number: string;

  subscription_plan?: string | null;

  logo_url?: string | null;
  stripe_account_id?: string | null;

  created_at: string;
  updated_at: string;
}

export interface Organizer {
  id: string;
  organization_id: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  status: 'active' | 'inactive' | 'pending';
  user_id?: string;
  created_at: string;
  updated_at: string;
}

export interface OrganizationFormData {
  company_name: string;
  address: string;
  email: string;
  postal_code: string;
  phone: string;
  city: string;
  mobile: string;
  status: string;

  contactFirstName: string;
  contactLastName: string;
  contactMobile: string;
  contactEmail: string;

  iban: string;
  btwNummer: string;
  facturatieEmail: string;
  kvkNummer: string;

  subscription_plan: string;
}

export interface OrganizerFormData {
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  status: string;
}
