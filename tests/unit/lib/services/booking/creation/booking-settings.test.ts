import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BookingSettings } from '@/lib/services/booking/creation/booking-settings';

type QueryResult = { data: Record<string, unknown> | null; error: { message: string } | null };

let resultsByTable: Record<string, QueryResult>;
const queries: Array<{ table: string; columns: string; keyColumn: string; keyValue: string }> = [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (keyColumn: string, keyValue: string) => {
          queries.push({ table, columns, keyColumn, keyValue });
          return { maybeSingle: async () => resultsByTable[table] ?? { data: null, error: null } };
        },
      }),
    }),
  }),
}));

const {
  depositFromSettings,
  fetchBookingSettings,
  personTypesFromSettings,
  rawExtrasConfigFromSettings,
} = await import('@/lib/services/booking/creation/booking-settings');
const { BookingRpcError } = await import('@/lib/services/booking/booking-errors');
const { DEFAULT_PERSON_TYPES } = await import('@/lib/types/person-type');

const IDS = { organizationId: 'org-1', tripId: 'trip-1' };

function settings(
  organization: Record<string, unknown> | null,
  trip: Record<string, unknown> | null,
): BookingSettings {
  return { organization, trip } as BookingSettings;
}

beforeEach(() => {
  resultsByTable = {};
  queries.length = 0;
});

describe('fetchBookingSettings', () => {
  it('reads one organization row and one trip row', async () => {
    resultsByTable = {
      organization_booking_settings: { data: { deposit_enabled_default: true }, error: null },
      trip_booking_settings: { data: { trip_is_bookable: true }, error: null },
    };

    expect(await fetchBookingSettings(IDS)).toEqual({
      organization: { deposit_enabled_default: true },
      trip: { trip_is_bookable: true },
    });
    expect(queries).toEqual([
      {
        table: 'organization_booking_settings',
        columns:
          'persons_config, deposit_enabled_default, deposit_percentage_default, payment_providers_default, extras_config',
        keyColumn: 'organization_id',
        keyValue: 'org-1',
      },
      {
        table: 'trip_booking_settings',
        columns:
          'persons_config_override, deposit_enabled, deposit_percentage, enable_booking_url, trip_is_bookable, is_sold_out, payment_providers, extras_config_override',
        keyColumn: 'trip_id',
        keyValue: 'trip-1',
      },
    ]);
  });

  it('answers null for a missing row', async () => {
    expect(await fetchBookingSettings(IDS)).toEqual({ organization: null, trip: null });
  });

  it.each(['organization_booking_settings', 'trip_booking_settings'])(
    'throws when %s cannot be read',
    async (table) => {
      resultsByTable = { [table]: { data: null, error: { message: 'connection refused' } } };

      await expect(fetchBookingSettings(IDS)).rejects.toBeInstanceOf(BookingRpcError);
    },
  );
});

describe('depositFromSettings', () => {
  it('takes the trip deposit over the organization default', () => {
    expect(
      depositFromSettings(
        settings(
          { deposit_enabled_default: false, deposit_percentage_default: 50 },
          { deposit_enabled: true, deposit_percentage: 25 },
        ),
      ),
    ).toEqual({ enabled: true, percentage: 25 });
  });

  it('falls back to the organization default per field', () => {
    expect(
      depositFromSettings(
        settings(
          { deposit_enabled_default: true, deposit_percentage_default: 30 },
          { deposit_enabled: null, deposit_percentage: null },
        ),
      ),
    ).toEqual({ enabled: true, percentage: 30 });
  });

  it('means no deposit without any configuration', () => {
    expect(depositFromSettings(settings(null, null))).toEqual({ enabled: false, percentage: 0 });
  });
});

describe('personTypesFromSettings', () => {
  it('takes the trip override over the organization config', () => {
    const resolved = personTypesFromSettings(
      settings(
        { persons_config: [{ name: 'Org Default', room_places: 1 }] },
        { persons_config_override: [{ name: 'Trip Override', room_places: 1 }] },
      ),
    );

    expect(resolved.map((personType) => personType.name)).toEqual(['Trip Override']);
  });

  it('uses the default person types without any configuration', () => {
    expect(personTypesFromSettings(settings(null, null)).map((type) => type.name)).toEqual(
      DEFAULT_PERSON_TYPES.map((type) => type.name),
    );
  });
});

describe('rawExtrasConfigFromSettings', () => {
  const ORG_EXTRAS = [{ code: 'visum' }];

  it.each([
    ['a trip override list', [{ code: 'trip' }], [{ code: 'trip' }]],
    ['an empty trip override list', [], []],
    ['no trip override', null, ORG_EXTRAS],
    ['a trip override that is not a list', { code: 'trip' }, ORG_EXTRAS],
  ])('with %s', (_label, tripOverride, expected) => {
    expect(
      rawExtrasConfigFromSettings(
        settings({ extras_config: ORG_EXTRAS }, { extras_config_override: tripOverride }),
      ),
    ).toEqual(expected);
  });

  it('answers no extras without any configuration', () => {
    expect(rawExtrasConfigFromSettings(settings(null, null))).toEqual([]);
  });
});
