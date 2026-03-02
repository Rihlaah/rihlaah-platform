// Database types for Rihlaah application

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

  // Contactpersoon
  contact_voornaam: string;
  contact_achternaam: string;
  contact_mobiel: string;
  contact_email: string;

  // Facturatiegegevens
  iban: string;
  btw_nummer: string;
  facturatie_email: string;
  kvk_nummer: string;

  // Abonnementsplan (legacy - use organization_subscriptions table instead)
  abonnementsplan?: string | null;

  // External integrations
  logo_url?: string | null;
  stripe_account_id?: string | null;

  // Timestamps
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

  // Auth fields
  user_id?: string; // Link to auth.users

  // Timestamps
  created_at: string;
  updated_at: string;
}

export interface Guide {
  id: string;
  organisatie_id: string;
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  groep_id?: string; // Will reference travel groups when implemented

  // Persoonsgegevens
  geboortedatum?: string;
  nationaliteit?: string;
  geslacht?: 'man' | 'vrouw' | 'anders';
  voorkeurstaal?: string;

  // Contactgegevens
  adres?: string;
  postcode?: string;
  woonplaats?: string;

  // Noodcontact
  noodcontact_relatie?: string;
  noodcontact_naam?: string;
  noodcontact_mobiel?: string;

  // Reis- en documentinformatie
  paspoortnummer?: string;
  paspoort_vervaldatum?: string;
  visum_status?: string;
  visum_vervaldatum?: string;

  // Medische en bijzondere behoeften
  medische_aandoeningen?: string;
  rolstoel?: boolean;

  // Profielfoto
  profielfoto_url?: string;

  // Toegang & appgebruik
  app_versie?: string;
  documenten_verificatiestatus?: 'pending' | 'compleet' | 'afgewezen';

  // Timestamps
  created_at: string;
  updated_at: string;
  created_by?: string;
}

export interface User {
  id: string;
  auth_user_id: string;
  email: string;
  voornaam?: string;
  achternaam?: string;
  mobiel?: string;
  role: ('admin' | 'organisator' | 'guide' | 'pilgrim')[];
  organisatie_id?: string; // Only for organisator, guide, pilgrim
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

// Form data types
export interface OrganisatieFormData {
  // Organisatiegegevens
  bedrijfsnaam: string;
  adres: string;
  email: string;
  postcode: string;
  telefoon: string;
  plaats: string;
  mobiel: string;
  status: string;

  // Contactpersoon
  contactVoornaam: string;
  contactAchternaam: string;
  contactMobiel: string;
  contactEmail: string;

  // Facturatiegegevens
  iban: string;
  btwNummer: string;
  facturatieEmail: string;
  kvkNummer: string;

  // Abonnementsplan (UUID of subscription plan)
  abonnementsplan: string;
}

export interface OrganisatorFormData {
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  status: string;
}

export interface GuideFormData {
  // Basis gegevens
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  status: string;
  profielfoto_url?: string;

  // Persoonsgegevens
  geboortedatum?: string;
  nationaliteit?: string;
  geslacht?: string;
  voorkeurstaal?: string;

  // Contactgegevens
  adres?: string;
  postcode?: string;
  woonplaats?: string;

  // Noodcontact
  noodcontact_relatie?: string;
  noodcontact_naam?: string;
  noodcontact_mobiel?: string;

  // Reis- en documentinformatie
  paspoortnummer?: string;
  paspoort_vervaldatum?: string;
  visum_status?: string;
  visum_vervaldatum?: string;

  // Medische en bijzondere behoeften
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

// Subscription types
export interface SubscriptionPlan {
  id: string;
  naam: string;
  prijs: number;
  price_per_pax: number; // Price per pilgrim (pax)
  organisatoren: number; // -1 for unlimited
  actieve_reizen: number; // -1 for unlimited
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
  custom_price_per_pax: number | null; // Optional override price per pilgrim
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

// Form data types for subscriptions
export interface SubscriptionPlanFormData {
  naam: string;
  prijs: number;
  price_per_pax: number; // Price per pilgrim (pax)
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
  custom_price_per_pax?: number | null; // Optional override price per pilgrim
}

export interface OrganizationWithSubscription {
  organisatie: {
    id: string;
    bedrijfsnaam: string;
    status: 'actief' | 'inactief' | 'pending';
  };
  subscription: OrganizationSubscriptionWithDetails | null;
}

export interface Trip {
  id: string;
  organisatie_id: string;
  reisnaam: string;
  reiscode: string;
  aantal_dagen: number;
  aantal_steden?: number;
  status: 'gepland' | 'op_reis' | 'gearchiveerd';
  startdatum: string;
  einddatum: string;
  beschrijving?: string;
  groups_count: number;
  pelgrims_count: number;
  begeleiders_info?: string;
  begeleider_id?: string;

  // Trip-specific settings (override organization defaults)
  max_groepsgrootte?: number;
  reis_publiceren_op_site?: boolean;
  pushbericht_reisschema_wijziging?: boolean;
  toon_reisschema_dagen_voor_vertrek?: number;
  stuur_survey_dagen_na_reis?: number;
  auto_deactiveer_pelgrims_dagen_na_reis?: number;

  slug?: string | null;

  created_at: string;
  updated_at: string;
}

export interface TripFormData {
  reisnaam: string;
  reiscode: string;
  aantal_dagen: number;
  status: 'gepland' | 'op_reis' | 'gearchiveerd';
  startdatum: string;
  einddatum: string;
  beschrijving?: string;
  groups_count?: number;
  pelgrims_count?: number;
  begeleiders_info?: string;
  begeleider_id?: string;
  aantal_steden?: number;
}

export interface TripFlight {
  id: string;
  trip_id: string;
  flight_type: 'heen' | 'terug';
  leg_order: number; // Order of flight segment within a trip and flight type (1 = first segment, 2 = second segment, etc.)
  connection_type: 'direct' | 'met_overstap';
  airline: string;
  flight_number: string;
  departure_time: string;
  departure_airport: string;
  arrival_airport: string;
  arrival_time: string;
  created_at: string;
  updated_at: string;
}

export interface TripAccommodation {
  id: string;
  trip_id: string;
  city: string;
  hotel_name: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time?: string;
  check_out_time?: string;
  created_at: string;
  updated_at: string;
}

export interface TripTransport {
  id: string;
  trip_id: string;
  route_name: string;
  transport_type: string;
  transport_date: string;
  transport_time: string;
  created_at: string;
  updated_at: string;
}

export interface RoomTypeCount {
  id: string;
  accommodation_id: string;
  room_type: string;
  count: number;
  remarks?: string;
  created_at: string;
  updated_at: string;
}

export interface RoomAvailability {
  id: string;
  accommodation_id: string;
  room_number: string;
  room_type: string;
  max_occupancy: number;
  is_available: boolean;
  gender_type?: 'Man' | 'Vrouw' | 'Gemengd';
  created_at: string;
  updated_at: string;
  assignments?: RoomAssignment[];
}

export interface RoomAssignment {
  id: string;
  room_availability_id: string;
  pilgrim_id: string;
  assigned_at: string;
  assigned_by?: string | null;
  pilgrim?: Pilgrim;
}

export interface AccommodationWithRooms extends TripAccommodation {
  room_availability?: RoomAvailability[];
  room_assignments?: RoomAssignment[];
}

export interface Group {
  id: string;
  trip_id: string;
  group_name: string;
  guide_id?: string | null;
  max_pilgrims: number;
  created_at: string;
  updated_at: string;

  // Populated fields
  guide?: Guide;
  pilgrims?: Pilgrim[];
  pilgrim_count?: number;
}

export interface GroupPilgrim {
  id: string;
  group_id: string;
  pilgrim_id: string;
  assigned_at: string;

  // Populated fields
  pilgrim?: Pilgrim;
  group?: Group;
}

export interface TripSettings {
  id: string;
  organisatie_id: string;
  max_groepsgrootte: number;
  pushbericht_reisschema_wijziging: boolean;
  toon_reisschema_dagen_voor_vertrek: number;
  stuur_survey_dagen_na_reis: number;
  auto_deactiveer_pelgrims_dagen_na_reis: number;
  created_at: string;
  updated_at: string;
}

export interface TripWithDetails extends Trip {
  flights: TripFlight[];
  accommodations: TripAccommodation[];
  transport: TripTransport[];
  pilgrims?: PilgrimWithGroup[];
  groups?: Group[];
  begeleider?: {
    id: string;
    voornaam: string;
    achternaam: string;
  };
}

export interface Pilgrim {
  id: string;
  auth_user_id?: string;
  organisatie_id: string;

  // Personal information
  voornaam: string;
  achternaam: string;
  geboortedatum: string;
  nationaliteit: string;
  geslacht: 'man' | 'vrouw';
  voorkeurstaal: string;
  profielfoto_url?: string;

  // Contact information
  email: string;
  mobiel: string;
  adres: string;
  postcode: string;
  woonplaats: string;

  // Emergency contact
  noodcontact_relatie: string;
  noodcontact_naam: string;
  noodcontact_mobiel: string;

  // Travel documents
  paspoortnummer: string;
  paspoort_vervaldatum: string;
  visum_status: 'Geldig' | 'Verlopen' | 'Aangevraagd' | 'Nog aanvragen';
  visum_vervaldatum?: string;

  // Medical and special needs
  medische_aandoeningen?: string;
  rolstoel?: boolean;

  // Customer interaction
  registratiedatum: string;
  laatste_interactie_datum?: string;
  voorkeursmethode_contact?: string;

  // Account and app usage
  verificatiestatus_documenten: 'Compleet' | 'Incompleet';
  appversie: string;

  // Room assignment (enriched from trip_pilgrims)
  room_type_booked?: '1-persoons' | '2-persoons' | '3-persoons' | '4-persoons' | null;

  created_at: string;
  updated_at: string;
}

// Extended Pilgrim interface for room assignment
export interface PilgrimForRoomAssignment extends Pilgrim {
  // Room assignment specific fields
  booking_number?: string;
  co_bookers_together?: boolean;
  room_type_booked?: '1-persoons' | '2-persoons' | '3-persoons' | '4-persoons';
}

// Pilgrim with group information (used in trip context)
export interface PilgrimWithGroup extends Pilgrim {
  group_name?: string | null;
}

// ============================================
// Discount Code Types
// ============================================

export type DiscountType = 'fixed' | 'percentage';
export type DiscountScope = 'total' | 'per_pax';

export interface DiscountCode {
  id: string;
  organisatie_id: string;
  code: string;
  value: number; // Discount value (fixed amount or percentage)
  discount_type: DiscountType; // 'fixed' or 'percentage'
  discount_scope: DiscountScope; // 'total' or 'per_pax'
  applies_to_all_trips: boolean;
  min_booking_amount: number | null; // Minimum booking amount to apply discount
  max_uses: number | null; // Maximum number of times this code can be used (null = unlimited)
  used_count: number; // Current number of times this code has been used
  is_active: boolean; // Whether this discount code is currently active
  starts_at: string | null; // When the discount code becomes active
  expires_at: string | null; // When the discount code expires
  created_at: string;
  updated_at: string;
}

export interface DiscountCodeTrip {
  id: string;
  discount_code_id: string;
  trip_id: string;
  created_at: string;
}

export interface DiscountCodeWithTrips extends DiscountCode {
  trips?: Trip[];
}

// Form data types for discount codes
export interface DiscountCodeFormData {
  code: string;
  value: number;
  discount_type: DiscountType;
  discount_scope: DiscountScope;
  applies_to_all_trips: boolean;
  is_active?: boolean; // Whether this discount code is currently active
  min_booking_amount?: number | null;
  max_uses?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
  trip_ids?: string[]; // Array of trip IDs when applies_to_all_trips is false
}

// ============================================
// Booking Types (with discount code support)
// ============================================

export interface Booking {
  id: string;
  booking_number: string;
  organisation_id: string;
  trip_id: string;
  main_pilgrim_id?: string | null;
  pilgrims_count: number;
  total_amount: number;
  rooms_amount: number;
  extras_amount: number;
  discount_code_id?: string | null; // FK to discount_codes
  discount_amount?: number | null; // Calculated discount amount applied to this booking
  room_selection: any; // JSONB
  extras_selection?: any | null; // JSONB
  payment_method: 'full' | 'deposit';
  booking_status: 'pending' | 'confirmed' | 'cancelled';
  payment_status: 'unpaid' | 'awaiting_payment' | 'deposit_paid' | 'paid' | 'failed' | 'refunded';
  deposit_amount?: number | null;
  payment_provider?: string | null;
  travelers_selection?: any | null; // JSONB
  payment_reminder_sent: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface BookingWithDiscount extends Booking {
  discount_code?: DiscountCode | null;
}
