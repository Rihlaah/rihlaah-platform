import { describe, expect, it } from 'vitest';

import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

/**
 * Card #240 slice P4 depends on this repository (built by another slice,
 * used verbatim here) to resolve a booking's person-type config as
 * trip override ?? organization default ?? DEFAULT_PERSON_TYPES.
 */

interface StubResult {
  data: Record<string, unknown> | null;
  error: { message: string } | null;
}

function stubSupabase(tables: Record<string, StubResult>) {
  return {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => tables[table] ?? { data: null, error: null },
        }),
      }),
    }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- minimal stub for the two methods the repository calls
  } as any;
}

describe('fetchPersonTypesForTrip', () => {
  it('prefers the trip override over the organization default', async () => {
    const supabase = stubSupabase({
      organization_booking_settings: {
        data: { persons_config: [{ name: 'Org Default', room_places: 1 }] },
        error: null,
      },
      trip_booking_settings: {
        data: { persons_config_override: [{ name: 'Trip Override', room_places: 1 }] },
        error: null,
      },
    });

    const result = await fetchPersonTypesForTrip(supabase, 'org-1', 'trip-1');

    expect(result.map((personType) => personType.name)).toEqual(['Trip Override']);
  });

  it('falls back to the organization default when there is no trip override', async () => {
    const supabase = stubSupabase({
      organization_booking_settings: {
        data: { persons_config: [{ name: 'Org Default', room_places: 1 }] },
        error: null,
      },
      trip_booking_settings: { data: null, error: null },
    });

    const result = await fetchPersonTypesForTrip(supabase, 'org-1', 'trip-1');

    expect(result.map((personType) => personType.name)).toEqual(['Org Default']);
  });

  it('falls back to DEFAULT_PERSON_TYPES when nothing is configured', async () => {
    const supabase = stubSupabase({
      organization_booking_settings: { data: null, error: null },
      trip_booking_settings: { data: null, error: null },
    });

    const result = await fetchPersonTypesForTrip(supabase, 'org-1', 'trip-1');

    expect(result.map((personType) => personType.name)).toEqual(
      DEFAULT_PERSON_TYPES.map((personType) => personType.name),
    );
  });

  it('degrades to the organization default when the trip query errors', async () => {
    const supabase = stubSupabase({
      organization_booking_settings: {
        data: { persons_config: [{ name: 'Org Default', room_places: 1 }] },
        error: null,
      },
      trip_booking_settings: { data: null, error: { message: 'invalid input syntax' } },
    });

    const result = await fetchPersonTypesForTrip(supabase, 'org-1', '');

    expect(result.map((personType) => personType.name)).toEqual(['Org Default']);
  });
});
