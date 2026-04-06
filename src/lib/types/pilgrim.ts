export interface Pilgrim {
  id: string;
  auth_user_id?: string;
  organisatie_id: string;

  voornaam: string;
  achternaam: string;
  geboortedatum: string;
  nationaliteit: string;
  geslacht: 'man' | 'vrouw';
  voorkeurstaal: string;
  profielfoto_url?: string;

  email: string;
  mobiel: string;
  adres: string;
  postcode: string;
  woonplaats: string;

  noodcontact_relatie: string;
  noodcontact_naam: string;
  noodcontact_mobiel: string;

  paspoortnummer: string;
  paspoort_vervaldatum: string;
  visum_status: 'Geldig' | 'Verlopen' | 'Aangevraagd' | 'Nog aanvragen';
  visum_vervaldatum?: string;

  medische_aandoeningen?: string;
  rolstoel?: boolean;

  registratiedatum: string;
  laatste_interactie_datum?: string;
  voorkeursmethode_contact?: string;

  verificatiestatus_documenten: 'Compleet' | 'Incompleet';
  appversie: string;

  room_type_booked?: '1-persoons' | '2-persoons' | '3-persoons' | '4-persoons' | null;

  created_at: string;
  updated_at: string;
}

export interface PilgrimForRoomAssignment extends Pilgrim {
  booking_number?: string;
  co_bookers_together?: boolean;
  room_type_booked?: '1-persoons' | '2-persoons' | '3-persoons' | '4-persoons';
}

export interface PilgrimWithGroup extends Pilgrim {
  group_name?: string | null;
}
