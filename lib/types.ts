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
  
  // Abonnementsplan (legacy - use organization_subscriptions table instead)
  abonnementsplan?: string | null
  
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

export interface Guide {
  id: string
  organisatie_id: string
  voornaam: string
  achternaam: string
  email: string
  mobiel: string
  status: 'actief' | 'inactief' | 'pending'
  groep_id?: string // Will reference travel groups when implemented
  
  // Timestamps
  created_at: string
  updated_at: string
  created_by?: string
}

export interface User {
  id: string
  auth_user_id: string
  email: string
  voornaam?: string
  achternaam?: string
  mobiel?: string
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
  
  // Abonnementsplan (UUID of subscription plan)
  abonnementsplan: string
}

export interface OrganisatorFormData {
  voornaam: string
  achternaam: string
  email: string
  mobiel: string
  status: string
}

export interface GuideFormData {
  voornaam: string
  achternaam: string
  email: string
  mobiel: string
  status: string
}

// Subscription types
export interface SubscriptionPlan {
  id: string
  naam: string
  prijs: number
  organisatoren: number // -1 for unlimited
  actieve_reizen: number // -1 for unlimited
  email_support: string
  support_24_7: boolean
  created_at: string
  updated_at: string
}

export interface OrganizationSubscription {
  id: string
  organisatie_id: string
  plan_id: string
  start_datum: string
  eind_datum: string
  status: 'actief' | 'inactief' | 'verlopen' | 'geannuleerd'
  created_at: string
  updated_at: string
}

export interface OrganizationSubscriptionWithDetails extends OrganizationSubscription {
  organisatie: {
    id: string
    bedrijfsnaam: string
  }
  plan: {
    id: string
    naam: string
    prijs: number
  }
}

// Form data types for subscriptions
export interface SubscriptionPlanFormData {
  naam: string
  prijs: number
  organisatoren: number
  actieve_reizen: number
  email_support: string
  support_24_7: boolean
}

export interface OrganizationSubscriptionFormData {
  plan_id: string
  start_datum: string
  eind_datum: string
  status: 'actief' | 'inactief' | 'verlopen' | 'geannuleerd'
}

export interface OrganizationWithSubscription {
  organisatie: {
    id: string
    bedrijfsnaam: string
    status: 'actief' | 'inactief' | 'pending'
  }
  subscription: OrganizationSubscriptionWithDetails | null
}
