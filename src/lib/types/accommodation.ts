export interface Accommodation {
  id: string;
  city_id: string;
  name: string;
  address: string | null;
  image_url: string | null;
  distance_to_mosque_meters: number | null;
  stars: number | null;
  rating_score: number | null;
  rating_source: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
