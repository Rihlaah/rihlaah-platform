import { supabase } from '@/lib/supabase/client';

import type { Airport } from '@/lib/types';

export const airportService = {
  /**
   * Every selectable airport. Deactivated rows are excluded: they stay on the
   * flights that already reference them (resolved from the flight's own id +
   * stored text) but are never offered as a new choice.
   */
  async getActive(): Promise<Airport[]> {
    const { data, error } = await supabase
      .from('airports')
      .select('*')
      .eq('is_active', true)
      .order('city', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data ?? []) as Airport[];
  },
};
