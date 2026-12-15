export type MollieOnboardingStatus = 'needs-data' | 'in-review' | 'completed';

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

  /** Card #703: language of e-mails and public pages for unknown recipients. */
  default_locale?: string | null;

  logo_url?: string | null;
  stripe_account_id?: string | null;
  /** Kept current by the account.updated webhook and the status check on Mijn organisatie. */
  stripe_charges_enabled?: boolean | null;
  stripe_details_submitted?: boolean | null;
  stripe_capabilities_updated_at?: string | null;

  payment_processor?: 'stripe' | 'mollie' | null;
  mollie_profile_id?: string | null;
  mollie_organization_id?: string | null;
  mollie_organization_name?: string | null;
  mollie_onboarding_status?: MollieOnboardingStatus | null;
  mollie_can_receive_payments?: boolean | null;
  mollie_methods?: Record<string, string> | null;
  mollie_connected_at?: string | null;
  mollie_disconnected_reason?: string | null;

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
  vatNumber: string;
  billingEmail: string;
  cocNumber: string;

  subscription_plan: string;

  defaultLocale: string;
}

export interface OrganizerFormData {
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  status: string;
}
