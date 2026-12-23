import { describe, expect, it, vi } from 'vitest';

import { loadTripOffer } from '@/lib/services/booking/amendment/amendment-trip-loader';

// Card #804: the wizard's room types come from the standard hotels only.

let tables: Record<string, unknown>;

vi.mock('@/lib/repositories/person-type-settings-repository', () => ({
  fetchPersonTypesForTrip: async () => [],
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const filters: string[][] = [];
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        in: (_column: string, ids: string[]) => {
          filters.push(ids);
          return builder;
        },
        maybeSingle: async () => ({ data: tables[table], error: null }),
        then: (resolve: (value: unknown) => unknown) => {
          const rows = tables[table] as Array<{ accommodation_id?: string }>;
          const data = filters.length
            ? rows.filter((row) => filters[0].includes(row.accommodation_id ?? ''))
            : rows;
          return resolve({ data, error: null });
        },
      };
      return builder;
    },
  }),
}));

const upgrade = (code: string, hotelId: string) => ({
  code,
  name: code,
  category: 'hotel_upgrade',
  unit_price: 600,
  max_per_person: 1,
  trip_accommodation_id: hotelId,
});

describe('loadTripOffer on a trip with an upgrade hotel', () => {
  it('offers the standard room types and names the hotels of an upgrade', async () => {
    tables = {
      trip_accommodations: [
        { id: 'voco', hotel_name: 'VOCO', city: 'Mekka' },
        { id: 'address', hotel_name: 'The Address', city: 'Mekka', upgrade_of_id: 'voco' },
      ],
      room_type_counts: [
        { id: 'r1', room_type: '3-persoons', price_per_person: 1, accommodation_id: 'voco' },
        { id: 'r2', room_type: '3-persoons', price_per_person: 9, accommodation_id: 'address' },
      ],
      trip_booking_settings: {
        extras_config_override: [upgrade('UP', 'address'), upgrade('GONE', 'elsewhere')],
      },
      organization_booking_settings: null,
    };

    const offer = await loadTripOffer({
      id: 't',
      trip_name: 'T',
      start_date: null,
      end_date: null,
      status: null,
      organization_id: 'o',
    });

    expect(offer.roomTypes.map((room) => room.id)).toEqual(['r1']);
    expect(offer.hasUpgradeHotel).toBe(true);
    expect(offer.extras.map((extra) => [extra.code, extra.upgrade])).toEqual([
      [
        'UP',
        {
          hotel_id: 'address',
          hotel_name: 'The Address',
          standard_hotel_id: 'voco',
          city: 'Mekka',
        },
      ],
    ]);
  });
});
