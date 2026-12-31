// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AIRLINE_ID, flightRow, packageRow } from '../../stubs/hajj-overview';
import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { hajjSeason, hajjTables, SEASON_ID, SEASON_SLUG } from './hajj-fixtures';
import { ORG_ID, segment, siteRequest } from './site-fixtures';

// GET /hajj/seasons/{slug}: the packages overview (hotels, flights and prices per package) that the
// client websites render, and `season.features.packages`.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const { GET } = await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/route');

const PACKAGE_ID = packageRow().id;
const LOGO = 'https://img.test/ek.png';
const STORED = { organization_id: ORG_ID, season_id: SEASON_ID, is_active: true };

function useSeason(packagesOn: boolean, rows: object[] = [{ ...packageRow(), ...STORED }]) {
  const season = hajjSeason({ features: { packages: packagesOn } });
  mocks.db = createFakeDb({
    ...hajjTables({ seasons: [season] }),
    hajj_packages: rows as never,
    airlines: [{ id: AIRLINE_ID, image_url: LOGO }],
  });
}

async function detail() {
  const response = await GET(
    siteRequest(`/hajj/seasons/${SEASON_SLUG}`),
    segment({ seasonSlug: SEASON_SLUG }),
  );
  expect(response.status).toBe(200);
  return response.json();
}

beforeEach(() => useSeason(true));

describe('site API: packages overview of a Hajj season', () => {
  it('answers every listed package with its hotels, flights and prices', async () => {
    const body = await detail();

    expect(body.season.features.packages).toBe(true);
    expect(body.packages).toEqual({
      currency: 'SAR',
      room_types: ['4-persoons', '3-persoons', '2-persoons'],
      items: [
        {
          id: PACKAGE_ID,
          name: 'Pakket 201',
          category: 'Premium',
          start_date: '2027-05-05',
          end_date: '2027-05-23',
          stays: [
            {
              city: 'Medina',
              hotel_name: 'Novotel Madinah',
              stars: 5,
              image_url: 'https://img.test/hotel.jpg',
              distance_to_mosque_meters: 300,
              check_in_date: '2027-05-05',
              check_out_date: '2027-05-09',
            },
            {
              city: 'Mekka',
              hotel_name: 'Voco Makkah by IHG',
              stars: 5,
              image_url: 'https://img.test/hotel.jpg',
              distance_to_mosque_meters: 300,
              check_in_date: '2027-05-09',
              check_out_date: '2027-05-23',
            },
          ],
          flights: [
            {
              airline: 'Emirates',
              airline_iata: 'EK',
              airline_image_url: LOGO,
              flight_price: 6208,
              note: null,
              outbound: {
                departure_city: 'Amsterdam',
                departure_iata: 'AMS',
                departure_time: '15:25',
                arrival_city: 'Medina',
                arrival_iata: 'MED',
                arrival_time: '03:00',
                arrival_day_offset: 1,
              },
              return: {
                departure_city: 'Jeddah',
                departure_iata: 'JED',
                departure_time: '07:50',
                arrival_city: 'Amsterdam',
                arrival_iata: 'AMS',
                arrival_time: '20:00',
                arrival_day_offset: 0,
              },
              prices: { '4-persoons': 37903.18, '3-persoons': 42917.64, '2-persoons': 52936.62 },
            },
          ],
        },
      ],
    });
  });

  it('keeps a way without details and a room type without a price out', async () => {
    const bare = flightRow({
      flight_price: null,
      price_4_person: null,
      return_departure_time: null,
      return_arrival_time: null,
      return_departure_airport: null,
      return_arrival_airport: null,
    });
    useSeason(true, [{ ...packageRow({ hajj_package_flights: [bare] }), ...STORED }]);

    const [flight] = (await detail()).packages.items[0].flights;

    expect(flight.return).toBeNull();
    expect(flight.flight_price).toBeNull();
    expect(Object.keys(flight.prices).sort()).toEqual(['2-persoons', '3-persoons']);
  });

  it('answers null with the switch off, without reading the packages', async () => {
    useSeason(false);

    const body = await detail();

    expect(body.season.features.packages).toBe(false);
    expect(body.packages).toBeNull();
    expect(mocks.db!.selects.map((select) => select.table)).not.toContain('hajj_packages');
  });

  it('answers null when no package has a hotel or a flight', async () => {
    const empty = packageRow({ hajj_package_stays: [], hajj_package_flights: [] });
    useSeason(true, [{ ...empty, ...STORED }]);

    expect((await detail()).packages).toBeNull();
  });

  // The platform can be live before the backend has the new tables.
  it('answers the rest of the season when the packages cannot be read', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.db!.failing.add('hajj_packages');

    const body = await detail();

    expect(body.packages).toBeNull();
    expect(body.steps.length).toBeGreaterThan(0);
    expect(logged).toHaveBeenCalledWith('[hajj] packages overview read failed', expect.any(Error));
    logged.mockRestore();
  });

  // The platform can be live before the backend has `airlines.image_url`.
  it('answers the packages without logos when the logos cannot be read', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.db!.failing.add('airlines');

    const [flight] = (await detail()).packages.items[0].flights;

    expect(flight.airline).toBe('Emirates');
    expect(flight.airline_image_url).toBeNull();
    const packages = mocks.db!.selects.find((select) => select.table === 'hajj_packages');
    expect(packages?.columns).toContain('airlines(id, name, iata_code)');
    logged.mockRestore();
  });
});
