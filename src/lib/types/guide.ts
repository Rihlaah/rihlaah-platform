export interface Guide {
  id: string;
  organisatie_id: string;
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  groep_id?: string;

  geboortedatum?: string;
  nationaliteit?: string;
  geslacht?: 'man' | 'vrouw' | 'anders';
  voorkeurstaal?: string;

  adres?: string;
  postcode?: string;
  woonplaats?: string;

  noodcontact_relatie?: string;
  noodcontact_naam?: string;
  noodcontact_mobiel?: string;

  paspoortnummer?: string;
  paspoort_vervaldatum?: string;
  visum_status?: string;
  visum_vervaldatum?: string;

  medische_aandoeningen?: string;
  rolstoel?: boolean;

  profielfoto_url?: string;

  app_versie?: string;
  documenten_verificatiestatus?: 'pending' | 'compleet' | 'afgewezen';

  created_at: string;
  updated_at: string;
  created_by?: string;
}

export interface GuideFormData {
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  status: string;
  profielfoto_url?: string;

  geboortedatum?: string;
  nationaliteit?: string;
  geslacht?: string;
  voorkeurstaal?: string;

  adres?: string;
  postcode?: string;
  woonplaats?: string;

  noodcontact_relatie?: string;
  noodcontact_naam?: string;
  noodcontact_mobiel?: string;

  paspoortnummer?: string;
  paspoort_vervaldatum?: string;
  visum_status?: string;
  visum_vervaldatum?: string;

  medische_aandoeningen?: string;
  rolstoel?: boolean;
}

export interface GuideDocument {
  id: string;
  guide_id: string;
  document_name: string;
  document_url: string;
  document_type?: string;
  upload_date: string;
  created_at: string;
  updated_at: string;
}

export interface GuideTravel {
  id: string;
  guide_id: string;
  travel_name: string;
  travel_date: string;
  travel_status: 'gepland' | 'op_reis' | 'voltooid' | 'geannuleerd' | 'gearchiveerd';
  created_at: string;
  updated_at: string;
}
