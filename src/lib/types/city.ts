export interface City {
  id: string;
  name: string;
  /** IANA zone of the city (card #681); null when not set yet. */
  time_zone?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
