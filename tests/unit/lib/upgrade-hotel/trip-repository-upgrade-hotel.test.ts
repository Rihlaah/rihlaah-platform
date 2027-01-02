import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tripService } from '@/lib/repositories/trip-repository';
import { HotelInUseError } from '@/lib/repositories/upgrade-hotel-repository';

// Card #801: a transport route names both hotels of a stay, and a hotel that is still referred to
// cannot be deleted.

type Row = Record<string, unknown>;

let tripStatus = 'planned';
let hotels: Row[] = [];
let routes: { id: string; route_name: string }[] = [];
let extras: Row[] = [];
let deleteError: { message: string; code?: string; details?: string } | null = null;
const inserted: Row[] = [];

const byFilters = (rows: Row[], filters: Row) =>
  rows.filter((row) => Object.entries(filters).every(([key, value]) => row[key] === value));

function run(table: string, op: string, payload: Row | undefined, filters: Row) {
  if (table === 'trips') {
    return { data: { status: tripStatus }, error: null };
  }
  if (table === 'trip_accommodations') {
    if (op === 'select') {
      return { data: byFilters(hotels, filters).map((hotel) => ({ ...hotel })), error: null };
    }
    if (op === 'insert') {
      const row = { id: 'new', ...payload };
      inserted.push(payload as Row);
      hotels.push(row);
      return { data: [row], error: null };
    }
    if (op === 'update') {
      byFilters(hotels, filters).forEach((hotel) => Object.assign(hotel, payload));
      return { data: byFilters(hotels, filters), error: null };
    }
    if (deleteError) {
      return { data: null, error: deleteError };
    }
    hotels = hotels.filter((hotel) => hotel.id !== filters.id);
    return { data: null, error: null };
  }
  if (table === 'trip_transport') {
    if (op === 'update') {
      routes = routes.map((route) =>
        route.id === filters.id ? { ...route, ...(payload as { route_name: string }) } : route,
      );
    }
    return { data: routes.map((route) => ({ ...route })), error: null };
  }
  if (table === 'trip_booking_settings') {
    return { data: [{ extras_config_override: extras }], error: null };
  }
  return { data: [], error: null };
}

function chain(table: string, op: string, payload?: Row) {
  const filters: Row = {};
  const one = () => {
    const result = run(table, op, payload, filters);
    const data = Array.isArray(result.data) ? (result.data[0] ?? null) : result.data;
    return Promise.resolve({ ...result, data });
  };
  const builder = {
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return builder;
    },
    select: () => builder,
    single: one,
    maybeSingle: one,
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(run(table, op, payload, filters)).then(resolve, reject),
  };
  return builder;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => chain(table, 'select'),
      insert: (payload: Row) => chain(table, 'insert', payload),
      update: (payload: Row) => chain(table, 'update', payload),
      delete: () => chain(table, 'delete'),
    }),
  },
}));

const hotel = (id: string, name: string, upgradeOf: string | null = null) => ({
  id,
  trip_id: 'trip',
  hotel_name: name,
  upgrade_of_id: upgradeOf,
});
const routeNames = () => routes.map((route) => route.route_name);

beforeEach(() => {
  tripStatus = 'planned';
  hotels = [hotel('voco', 'VOCO'), hotel('address', 'The Address', 'voco')];
  routes = [{ id: 'r1', route_name: 'Jayden Hotel > VOCO / The Address' }];
  extras = [];
  deleteError = null;
  inserted.length = 0;
});

describe('transport routes of a stay with an upgrade hotel', () => {
  it('follow a change of the standard hotel', async () => {
    await tripService.updateAccommodation('voco', { hotel_name: 'Hilton' });

    expect(routeNames()).toEqual(['Jayden Hotel > Hilton / The Address']);
  });

  it('follow a change of the upgrade hotel', async () => {
    await tripService.updateAccommodation('address', { hotel_name: 'Fairmont' });

    expect(routeNames()).toEqual(['Jayden Hotel > VOCO / Fairmont']);
  });

  it('name the upgrade hotel once it is added, sending only the hotel', async () => {
    hotels = [hotel('voco', 'VOCO')];
    routes = [{ id: 'r1', route_name: 'Jayden Hotel > VOCO' }];

    const id = await tripService.createUpgradeHotel('trip', {
      upgrade_of_id: 'voco',
      hotel_name: 'The Address',
    });

    expect(id).toBe('new');

    expect(Object.keys(inserted[0]).sort()).toEqual([
      'created_at',
      'hotel_name',
      'trip_id',
      'updated_at',
      'upgrade_of_id',
    ]);
    expect(routeNames()).toEqual(['Jayden Hotel > VOCO / The Address']);
  });

  it('drop the upgrade hotel once it is deleted', async () => {
    await tripService.deleteAccommodation('address');

    expect(routeNames()).toEqual(['Jayden Hotel > VOCO']);
  });
});

describe('a hotel that is still referred to', () => {
  const refusal = (code: string, details: Row) => ({
    message: code,
    code: 'P0001',
    details: JSON.stringify(details),
  });
  const refusedReferences = async (hotelId: string) => {
    const failure = await tripService.deleteAccommodation(hotelId).catch((error) => error);
    expect(failure).toBeInstanceOf(HotelInUseError);
    return (failure as HotelInUseError).references;
  };

  it.each(['ACCOMMODATION_USED_BY_BOOKING', 'ACCOMMODATION_USED_BY_EXTRA'])(
    'says what refers to it on %s',
    async (code) => {
      deleteError = refusal(code, {
        hotel_name: 'The Address',
        upgrade_hotels: [],
        booking_numbers: ['BK-1'],
        extras: ['Hotel-upgrade The Address'],
      });

      expect(await refusedReferences('address')).toEqual({
        hotelName: 'The Address',
        standardName: null,
        upgradeNames: [],
        extraNames: ['Hotel-upgrade The Address'],
        bookingNumbers: ['BK-1'],
      });
      expect(routeNames()).toEqual(['Jayden Hotel > VOCO / The Address']);
    },
  );

  it('names the upgrade hotel that hangs on a standard hotel', async () => {
    deleteError = refusal('ACCOMMODATION_HAS_UPGRADE_HOTEL', {
      hotel_name: 'VOCO',
      upgrade_hotels: ['The Address'],
      booking_numbers: [],
      extras: [],
    });

    expect(await refusedReferences('voco')).toMatchObject({
      standardName: 'VOCO',
      upgradeNames: ['The Address'],
    });
  });

  it('still explains a refusal of another reference', async () => {
    deleteError = { message: 'violates foreign key constraint', code: '23503' };

    expect(await refusedReferences('address')).toMatchObject({
      hotelName: 'The Address',
      bookingNumbers: [],
    });
  });

  it('keeps other database errors as they were', async () => {
    deleteError = { message: 'boom' };

    await expect(tripService.deleteAccommodation('address')).rejects.toThrow(
      'Database error: boom',
    );
  });
});

describe('an archived trip', () => {
  it('refuses a new upgrade hotel', async () => {
    tripStatus = 'archived';

    await expect(
      tripService.createUpgradeHotel('trip', { upgrade_of_id: 'voco', hotel_name: 'X' }),
    ).rejects.toThrow('gearchiveerd');
    expect(inserted).toEqual([]);
  });
});
