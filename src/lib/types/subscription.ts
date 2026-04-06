export interface SubscriptionPlan {
  id: string;
  naam: string;
  prijs: number;
  price_per_pax: number;
  organisatoren: number;
  actieve_reizen: number;
  email_support: string;
  support_24_7: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrganizationSubscription {
  id: string;
  organisatie_id: string;
  plan_id: string;
  start_datum: string;
  eind_datum: string;
  status: 'actief' | 'inactief' | 'verlopen' | 'geannuleerd';
  custom_price_per_pax: number | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationSubscriptionWithDetails extends OrganizationSubscription {
  organisatie: {
    id: string;
    bedrijfsnaam: string;
  };
  plan: {
    id: string;
    naam: string;
    prijs: number;
    price_per_pax: number;
  };
}

export interface SubscriptionPlanFormData {
  naam: string;
  prijs: number;
  price_per_pax: number;
  organisatoren: number;
  actieve_reizen: number;
  email_support: string;
  support_24_7: boolean;
}

export interface OrganizationSubscriptionFormData {
  plan_id: string;
  start_datum: string;
  eind_datum: string;
  status: 'actief' | 'inactief' | 'verlopen' | 'geannuleerd';
  custom_price_per_pax?: number | null;
}

export interface OrganizationWithSubscription {
  organisatie: {
    id: string;
    bedrijfsnaam: string;
    status: 'actief' | 'inactief' | 'pending';
  };
  subscription: OrganizationSubscriptionWithDetails | null;
}
