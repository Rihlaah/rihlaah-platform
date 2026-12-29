/**
 * Airport reference data (`public.airports`).
 *
 * Rows are admin-managed and publicly readable. `trip_flights` links to them
 * via `departure_airport_id` / `arrival_airport_id`; a database trigger derives
 * the legacy `departure_airport` / `arrival_airport` text columns from the FK,
 * so the app writes the ids only and reads the text for display.
 */
export interface Airport {
  id: string;
  name: string;
  city: string;
  country: string;
  iata_code: string;
  /** IANA zone of the airport (card #681); null when not set yet. */
  time_zone?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
