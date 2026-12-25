export interface User {
  id: string;
  auth_user_id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  mobile?: string;
  role: ('admin' | 'organizer' | 'guide' | 'pilgrim' | 'app_organizer')[];
  organization_id?: string;
  status: 'active' | 'inactive' | 'pending';
  created_by?: string;
  last_activity?: string;
  last_login?: string;
  created_at: string;
  updated_at: string;
}

export interface AdminGrantSummary {
  sessionId: string;
  organizationId: string;
  companyName: string;
  expiresAt: string;
}

export interface UserWithOrganization extends User {
  organization?: {
    id: string;
    company_name: string;
  };
  created_by_user?: {
    id: string;
    first_name?: string;
    last_name?: string;
  };
  /** Set only for an admin acting as organizer of this org via a grant (card #281). */
  admin_grant?: AdminGrantSummary;
}

export interface UserOrganization {
  organization_id: string;
  role: ('admin' | 'organizer' | 'guide' | 'pilgrim' | 'app_organizer')[];
  status: 'active' | 'inactive' | 'pending';
  organization: {
    id: string;
    company_name: string;
  } | null;
}
