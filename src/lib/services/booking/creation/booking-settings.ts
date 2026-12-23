import { isBookableExtra } from '@/lib/booking-settings/booking-categories';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { type PersonTypeConfig, resolvePersonTypes } from '@/lib/types/person-type';

import { BookingRpcError } from '../booking-errors';

import type { UpgradeExtraFields } from '@/lib/booking-settings/booking-categories';
import type { PaymentProviders } from '@/lib/utils/payment-provider-enablement';

// Load-gate PR 8 (P3.2): the booking settings one booking-create request needs,
// read as one organization row and one trip row and passed down as arguments.
// Never cached between requests: prices, capacity and payment settings are
// always fresh. A failed read throws, so a booking is never priced with "no
// deposit, default person types, no providers" because a read failed. A
// missing row (no error) is a valid answer and keeps today's defaults.

export interface OrganizationBookingSettings {
  persons_config: unknown;
  deposit_enabled_default: boolean | null;
  deposit_percentage_default: number | null;
  payment_providers_default: PaymentProviders | null;
  extras_config: unknown;
}

export interface TripBookingSettings {
  persons_config_override: unknown;
  deposit_enabled: boolean | null;
  deposit_percentage: number | null;
  enable_booking_url: boolean | null;
  trip_is_bookable: boolean | null;
  is_sold_out: boolean | null;
  payment_providers: PaymentProviders | null;
  extras_config_override: unknown;
}

export interface BookingSettings {
  organization: OrganizationBookingSettings | null;
  trip: TripBookingSettings | null;
}

export interface DepositSettings {
  enabled: boolean;
  percentage: number;
}

const ORGANIZATION_SETTINGS_COLUMNS =
  'persons_config, deposit_enabled_default, deposit_percentage_default, payment_providers_default, extras_config';

const TRIP_SETTINGS_COLUMNS =
  'persons_config_override, deposit_enabled, deposit_percentage, enable_booking_url, trip_is_bookable, is_sold_out, payment_providers, extras_config_override';

async function readSettingsRow<Row>(query: {
  table: string;
  columns: string;
  keyColumn: string;
  keyValue: string;
}): Promise<Row | null> {
  const { data, error } = await getSupabaseAdmin()
    .from(query.table)
    .select(query.columns)
    .eq(query.keyColumn, query.keyValue)
    .maybeSingle();
  if (error) {
    throw new BookingRpcError(`Failed to read ${query.table}: ${error.message}`);
  }
  return (data as Row | null) ?? null;
}

// Call only after the trip is verified to belong to the organization.
export async function fetchBookingSettings(input: {
  organizationId: string;
  tripId: string;
}): Promise<BookingSettings> {
  const [organization, trip] = await Promise.all([
    readSettingsRow<OrganizationBookingSettings>({
      table: 'organization_booking_settings',
      columns: ORGANIZATION_SETTINGS_COLUMNS,
      keyColumn: 'organization_id',
      keyValue: input.organizationId,
    }),
    readSettingsRow<TripBookingSettings>({
      table: 'trip_booking_settings',
      columns: TRIP_SETTINGS_COLUMNS,
      keyColumn: 'trip_id',
      keyValue: input.tripId,
    }),
  ]);
  return { organization, trip };
}

// trip override ?? organization default ?? DEFAULT_PERSON_TYPES, the same
// precedence fetchPersonTypesForTrip applies.
export function personTypesFromSettings(settings: BookingSettings): PersonTypeConfig[] {
  return resolvePersonTypes(
    settings.trip?.persons_config_override ?? null,
    settings.organization?.persons_config ?? null,
  );
}

// Same precedence the booking page uses client-side: the trip override wins
// over the organization default, and no configuration means no deposit.
export function depositFromSettings(settings: BookingSettings): DepositSettings {
  return {
    enabled:
      settings.trip?.deposit_enabled ?? settings.organization?.deposit_enabled_default ?? false,
    percentage:
      settings.trip?.deposit_percentage ?? settings.organization?.deposit_percentage_default ?? 0,
  };
}

// A trip override list wins, even an empty one; otherwise the organization's
// list, and no list at all means no extras.
export function rawExtrasConfigFromSettings(settings: BookingSettings): unknown[] {
  return configuredExtrasFromSettings(settings).filter((extra) =>
    isBookableExtra(extra as UpgradeExtraFields),
  );
}

export function configuredExtrasFromSettings(settings: BookingSettings): unknown[] {
  const tripOverride = settings.trip?.extras_config_override;
  if (tripOverride && Array.isArray(tripOverride)) {
    return tripOverride;
  }
  const organizationExtras = settings.organization?.extras_config;
  return Array.isArray(organizationExtras) ? organizationExtras : [];
}
