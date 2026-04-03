import { supabase } from '@/lib/supabase/client';

import type { TripSettings } from '@/lib/types';

const DEFAULT_MAX_GROUP_SIZE = 15;
const DEFAULT_SHOW_SCHEDULE_DAYS_BEFORE_DEPARTURE = 7;
const DEFAULT_SEND_SURVEY_DAYS_AFTER_TRIP = 1;
const DEFAULT_AUTO_DEACTIVATE_PILGRIMS_DAYS_AFTER_TRIP = 14;

function buildDefaultSettings(organisatieId: string) {
  return {
    organisatie_id: organisatieId,
    max_groepsgrootte: DEFAULT_MAX_GROUP_SIZE,
    pushbericht_reisschema_wijziging: true,
    toon_reisschema_dagen_voor_vertrek: DEFAULT_SHOW_SCHEDULE_DAYS_BEFORE_DEPARTURE,
    stuur_survey_dagen_na_reis: DEFAULT_SEND_SURVEY_DAYS_AFTER_TRIP,
    auto_deactiveer_pelgrims_dagen_na_reis: DEFAULT_AUTO_DEACTIVATE_PILGRIMS_DAYS_AFTER_TRIP,
  };
}

export const tripSettingsService = {
  async getByOrganisatieId(organisatieId: string): Promise<TripSettings> {
    const { data, error } = await supabase
      .from('trip_settings')
      .select('*')
      .eq('organisatie_id', organisatieId)
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripSettings;
  },

  async createDefault(organisatieId: string): Promise<TripSettings> {
    const { data, error } = await supabase
      .from('trip_settings')
      .insert(buildDefaultSettings(organisatieId))
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripSettings;
  },

  async getOrCreate(organisatieId: string): Promise<TripSettings> {
    try {
      return await this.getByOrganisatieId(organisatieId);
    } catch {
      return await this.createDefault(organisatieId);
    }
  },

  async update(
    settingsId: string,
    settingsData: Partial<
      Omit<TripSettings, 'id' | 'organisatie_id' | 'created_at' | 'updated_at'>
    >,
  ): Promise<TripSettings> {
    const { data, error } = await supabase
      .from('trip_settings')
      .update({
        ...settingsData,
        updated_at: new Date().toISOString(),
      })
      .eq('id', settingsId)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripSettings;
  },

  async getMaxGroepsgrootte(organisatieId: string): Promise<number> {
    try {
      const settings = await this.getOrCreate(organisatieId);
      return settings.max_groepsgrootte;
    } catch {
      return DEFAULT_MAX_GROUP_SIZE;
    }
  },
};
