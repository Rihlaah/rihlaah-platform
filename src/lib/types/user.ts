export interface User {
  id: string;
  auth_user_id: string;
  email: string;
  voornaam?: string;
  achternaam?: string;
  mobiel?: string;
  role: ('admin' | 'organisator' | 'guide' | 'pilgrim')[];
  organisatie_id?: string;
  status: 'actief' | 'inactief' | 'pending';
  created_by?: string;
  last_activity?: string;
  last_login?: string;
  created_at: string;
  updated_at: string;
}

export interface UserWithOrganisatie extends User {
  organisatie?: {
    id: string;
    bedrijfsnaam: string;
  };
  created_by_user?: {
    id: string;
    voornaam?: string;
    achternaam?: string;
  };
}

export interface UserOrganisation {
  organisatie_id: string;
  role: ('admin' | 'organisator' | 'guide' | 'pilgrim')[];
  status: 'actief' | 'inactief' | 'pending';
  organisatie: {
    id: string;
    bedrijfsnaam: string;
  } | null;
}
