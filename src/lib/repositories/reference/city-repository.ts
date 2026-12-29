import { supabase } from '@/lib/supabase/client';

import type { City } from '@/lib/types';

export const cityService = {
  async getActive(): Promise<City[]> {
    const { data, error } = await supabase
      .from('cities')
      .select('id, name, time_zone, is_active, created_at, updated_at')
      .eq('is_active', true)
      .order('name');

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as City[];
  },
};
