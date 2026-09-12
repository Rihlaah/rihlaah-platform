/**
 * Airline reference data (`public.airlines`).
 *
 * Rows are admin-managed and publicly readable. `trip_flights` links to them
 * via `airline_id`; a database trigger derives the legacy `airline` text
 * column from the FK, so the app writes the id only and reads the text for
 * display.
 */
export interface Airline {
  id: string;
  name: string;
  iata_code: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
