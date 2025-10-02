// Database types for Rihlaah application

export interface Organisatie {
  id: string
  bedrijfsnaam: string
  adres: string
  email: string
  postcode: string
  telefoon: string
  plaats: string
  mobiel: string
  status: 'actief' | 'inactief' | 'pending'
  
  // Contactpersoon
  contact_voornaam: string
  contact_achternaam: string
  contact_mobiel: string
  contact_email: string
  
  // Facturatiegegevens
  iban: string
  btw_nummer: string
  facturatie_email: string
  kvk_nummer: string
  
  // Abonnementsplan
  abonnementsplan: 'basic' | 'premium' | 'enterprise'
  
  // Timestamps
  created_at: string
  updated_at: string
}

export interface Organisator {
  id: string
  organisatie_id: string
  voornaam: string
  achternaam: string
  email: string
  mobiel: string
  status: 'actief' | 'inactief' | 'pending'
  
  // Auth fields
  user_id?: string // Link to auth.users
  
  // Timestamps
  created_at: string
  updated_at: string
}

export interface User {
  id: string
  auth_user_id: string
  email: string
  voornaam?: string
  achternaam?: string
  role: 'admin' | 'organisator' | 'guide' | 'pilgrim'
  organisatie_id?: string // Only for organisator, guide, pilgrim
  status: 'actief' | 'inactief' | 'pending'
  created_by?: string
  last_activity?: string
  last_login?: string
  created_at: string
  updated_at: string
}

export interface UserWithOrganisatie extends User {
  organisatie?: {
    id: string
    bedrijfsnaam: string
  }
  created_by_user?: {
    id: string
    voornaam?: string
    achternaam?: string
  }
}

// Form data types
export interface OrganisatieFormData {
  // Organisatiegegevens
  bedrijfsnaam: string
  adres: string
  email: string
  postcode: string
  telefoon: string
  plaats: string
  mobiel: string
  status: string
  
  // Contactpersoon
  contactVoornaam: string
  contactAchternaam: string
  contactMobiel: string
  contactEmail: string
  
  // Facturatiegegevens
  iban: string
  btwNummer: string
  facturatieEmail: string
  kvkNummer: string
  
  // Abonnementsplan
  abonnementsplan: string
}

export interface OrganisatorFormData {
  voornaam: string
  achternaam: string
  email: string
  mobiel: string
  status: string
}
