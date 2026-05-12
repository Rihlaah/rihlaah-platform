export interface User {
  id: string;
  auth_user_id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  mobile?: string;
  role: ('admin' | 'organizer' | 'guide' | 'pilgrim')[];
  organization_id?: string;
  status: 'active' | 'inactive' | 'pending';
  created_by?: string;
  last_activity?: string;
  last_login?: string;
  created_at: string;
  updated_at: string;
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
}

export interface UserOrganization {
  organization_id: string;
  role: ('admin' | 'organizer' | 'guide' | 'pilgrim')[];
  status: 'active' | 'inactive' | 'pending';
  organization: {
    id: string;
    company_name: string;
  } | null;
}
