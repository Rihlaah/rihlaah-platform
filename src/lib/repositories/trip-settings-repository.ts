import {
  assertValidPaymentReminderDays,
  DEFAULT_PAYMENT_REMINDER_DAYS,
  toSettingsWriteError,
} from '@/lib/helpers/payment-reminder-days';
import { supabase } from '@/lib/supabase/client';

import type { TripSettings } from '@/lib/types';

const DEFAULT_MAX_GROUP_SIZE = 15;
const DEFAULT_SHOW_SCHEDULE_DAYS_BEFORE_DEPARTURE = 7;
const DEFAULT_SEND_SURVEY_DAYS_AFTER_TRIP = 1;
const DEFAULT_AUTO_DEACTIVATE_PILGRIMS_DAYS_AFTER_TRIP = 14;

function buildDefaultSettings(organizationId: string) {
  return {
    organization_id: organizationId,
    max_group_size: DEFAULT_MAX_GROUP_SIZE,
    notify_on_schedule_change: true,
    show_schedule_days_before_departure: DEFAULT_SHOW_SCHEDULE_DAYS_BEFORE_DEPARTURE,
    send_survey_days_after_trip: DEFAULT_SEND_SURVEY_DAYS_AFTER_TRIP,
    auto_deactivate_pilgrims_days_after_trip: DEFAULT_AUTO_DEACTIVATE_PILGRIMS_DAYS_AFTER_TRIP,
    payment_reminder_days_before_departure: DEFAULT_PAYMENT_REMINDER_DAYS,
  };
}

export const tripSettingsService = {
  // An organization without a settings row is normal: answer null, not a 406.
  async findByOrganizationId(organizationId: string): Promise<TripSettings | null> {
    const { data, error } = await supabase
      .from('trip_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data as TripSettings | null) ?? null;
  },

  async getByOrganizationId(organizationId: string): Promise<TripSettings> {
    const settings = await this.findByOrganizationId(organizationId);
    if (!settings) {
      throw new Error('Database error: trip settings not found');
    }
    return settings;
  },

  async createDefault(organizationId: string): Promise<TripSettings> {
    const { data, error } = await supabase
      .from('trip_settings')
      .insert(buildDefaultSettings(organizationId))
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripSettings;
  },

  async getOrCreate(organizationId: string): Promise<TripSettings> {
    try {
      const existing = await this.findByOrganizationId(organizationId);
      return existing ?? (await this.createDefault(organizationId));
    } catch {
      return await this.createDefault(organizationId);
    }
  },

  async update(
    settingsId: string,
    settingsData: Partial<
      Omit<TripSettings, 'id' | 'organization_id' | 'created_at' | 'updated_at'>
    >,
  ): Promise<TripSettings> {
    assertValidPaymentReminderDays(settingsData);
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
      throw toSettingsWriteError(error.message);
    }

    return data as TripSettings;
  },

  async getMaxGroepsgrootte(organizationId: string): Promise<number> {
    try {
      const settings = await this.getOrCreate(organizationId);
      return settings.max_group_size;
    } catch {
      return DEFAULT_MAX_GROUP_SIZE;
    }
  },
};
