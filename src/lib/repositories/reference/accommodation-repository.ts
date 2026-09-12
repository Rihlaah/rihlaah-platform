import { supabase } from '@/lib/supabase/client';

import type { Accommodation } from '@/lib/types';

const ACTIVE_ACCOMMODATION_COLUMNS =
  'id, city_id, name, address, image_url, distance_to_mosque_meters, stars, rating_score, rating_source, is_active, created_at, updated_at';

export const accommodationService = {
  async getActive(): Promise<Accommodation[]> {
    const { data, error } = await supabase
      .from('accommodations')
      .select(ACTIVE_ACCOMMODATION_COLUMNS)
      .eq('is_active', true)
      .order('name');

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Accommodation[];
  },
};
