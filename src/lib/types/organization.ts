export interface Organisatie {
  id: string;
  bedrijfsnaam: string;
  adres: string;
  email: string;
  postcode: string;
  telefoon: string;
  plaats: string;
  mobiel: string;
  status: 'actief' | 'inactief' | 'pending';

  contact_voornaam: string;
  contact_achternaam: string;
  contact_mobiel: string;
  contact_email: string;

  iban: string;
  btw_nummer: string;
  facturatie_email: string;
  kvk_nummer: string;

  abonnementsplan?: string | null;

  logo_url?: string | null;
  stripe_account_id?: string | null;

  created_at: string;
  updated_at: string;
}

export interface Organisator {
  id: string;
  organisatie_id: string;
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  status: 'actief' | 'inactief' | 'pending';
  user_id?: string;
  created_at: string;
  updated_at: string;
}

export interface OrganisatieFormData {
  bedrijfsnaam: string;
  adres: string;
  email: string;
  postcode: string;
  telefoon: string;
  plaats: string;
  mobiel: string;
  status: string;

  contactVoornaam: string;
  contactAchternaam: string;
  contactMobiel: string;
  contactEmail: string;

  iban: string;
  btwNummer: string;
  facturatieEmail: string;
  kvkNummer: string;

  abonnementsplan: string;
}

export interface OrganisatorFormData {
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  status: string;
}
