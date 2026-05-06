export interface SubscriptionPlan {
  id: string;
  naam: string;
  prijs: number;
  price_per_pax: number;
  organizers: number;
  actieve_reizen: number;
  email_support: string;
  support_24_7: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrganizationSubscription {
  id: string;
  organization_id: string;
  plan_id: string;
  start_date: string;
  end_date: string;
  status: 'active' | 'inactive' | 'expired' | 'cancelled';
  custom_price_per_pax: number | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationSubscriptionWithDetails extends OrganizationSubscription {
  organization: {
    id: string;
    company_name: string;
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
  organizers: number;
  actieve_reizen: number;
  email_support: string;
  support_24_7: boolean;
}

export interface OrganizationSubscriptionFormData {
  plan_id: string;
  start_date: string;
  end_date: string;
  status: 'active' | 'inactive' | 'expired' | 'cancelled';
  custom_price_per_pax?: number | null;
}

export interface OrganizationWithSubscription {
  organization: {
    id: string;
    company_name: string;
    status: 'active' | 'inactive' | 'pending';
  };
  subscription: OrganizationSubscriptionWithDetails | null;
}
