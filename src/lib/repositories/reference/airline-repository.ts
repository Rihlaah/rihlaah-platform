import { supabase } from '@/lib/supabase/client';

import type { Airline } from '@/lib/types';

export const airlineService = {
  /**
   * Every selectable airline. Deactivated rows are excluded: they stay on the
   * flights that already reference them (resolved from the flight's own id +
   * stored text) but are never offered as a new choice.
   */
  async getActive(): Promise<Airline[]> {
    const { data, error } = await supabase
      .from('airlines')
      .select('*')
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data ?? []) as Airline[];
  },
};
