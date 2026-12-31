import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

import { HajjPackageRepositoryError } from '@/lib/services/hajj-packages/hajj-package-errors';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

// The overview of one package as its editor reads and saves it: as the signed-in organiser, one
// RPC per save, and what the database refuses becomes its own error.

const ORG_ID = 'org-1';
const SEASON_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const PACKAGE_ID = '1a2b3c4d-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const HOTEL = '11111111-1111-4111-8111-111111111111';
const AIRLINE = '22222222-2222-4222-8222-222222222222';
const AIRPORT = '33333333-3333-4333-8333-333333333333';
const USER_CLIENT = { marker: 'user-client' };
const REQUEST = {
  authHeader: 'Bearer access-token',
  organizationId: ORG_ID,
  seasonId: SEASON_ID,
  packageId: PACKAGE_ID,
};
const TARGET = { organizationId: ORG_ID, seasonId: SEASON_ID, packageId: PACKAGE_ID };
const translate = (key: string) => key;

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  findSeasonRow: vi.fn(),
  findPackageRow: vi.fn(),
  findEditorOverviewRow: vi.fn(),
  saveOverview: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
}));
vi.mock('@/lib/repositories/hajj-season-admin-repository', () => ({
  findSeasonRow: mocks.findSeasonRow,
}));
vi.mock('@/lib/repositories/hajj-package-repository', () => ({
  findPackageRow: mocks.findPackageRow,
}));
vi.mock('@/lib/repositories/hajj-package-overview-repository', () => ({
  findEditorOverviewRow: mocks.findEditorOverviewRow,
  saveOverview: mocks.saveOverview,
}));

const { getHajjPackageOverview, saveHajjPackageOverview } =
  await import('@/lib/services/hajj-overview-editor/overview-editor-service');
const { HajjOverviewRejectedError } =
  await import('@/lib/services/hajj-overview-editor/overview-editor-errors');
const { HajjPackagePermissionError, HajjPackageTripError } =
  await import('@/lib/services/hajj-packages/hajj-package-errors');

const airport = (city: string, name: string) => ({ city, name });

const ROW = {
  start_date: '2027-05-05',
  end_date: null,
  hajj_package_stays: [
    {
      accommodation_id: HOTEL,
      check_in_date: '2027-05-09',
      check_out_date: null,
      sort_order: 1,
      accommodations: { name: 'Voco', city_id: 'mekka', cities: { name: 'Mekka' } },
    },
    {
      accommodation_id: HOTEL,
      check_in_date: null,
      check_out_date: null,
      sort_order: 0,
      accommodations: { name: 'Novotel', city_id: 'medina', cities: { name: 'Medina' } },
    },
  ],
  hajj_package_flights: [
    {
      airline_id: AIRLINE,
      airlines: { name: 'Emirates' },
      flight_price: 6208,
      note: null,
      sort_order: 0,
      price_1_person: null,
      price_2_person: null,
      price_3_person: null,
      price_4_person: 37903.18,
      outbound_departure_airport_id: AIRPORT,
      outbound_arrival_airport_id: null,
      outbound_departure_time: '15:25:00',
      outbound_arrival_time: null,
      outbound_arrival_day_offset: 1,
      return_departure_airport_id: null,
      return_arrival_airport_id: null,
      return_departure_time: null,
      return_arrival_time: null,
      return_arrival_day_offset: 0,
      outbound_departure_airport: airport('Amsterdam', 'Schiphol'),
      outbound_arrival_airport: null,
      return_departure_airport: null,
      return_arrival_airport: null,
    },
  ],
};

const LEG = {
  departureAirportId: AIRPORT,
  arrivalAirportId: '',
  departureTime: '15:25',
  arrivalTime: '',
  arrivalDayOffset: '1',
};
const INPUT = {
  startDate: '2027-05-05',
  endDate: '',
  stays: [{ accommodationId: HOTEL, checkInDate: '', checkOutDate: '' }],
  flights: [
    {
      airlineId: AIRLINE,
      flightPrice: '',
      note: ' Onder voorbehoud ',
      outbound: LEG,
      return: { ...LEG, departureAirportId: '', departureTime: '', arrivalDayOffset: '0' },
      prices: { '4-persoons': '37.903,18' },
    },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID });
  mocks.createBearerUserClient.mockReturnValue(USER_CLIENT);
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.findSeasonRow.mockResolvedValue({ id: SEASON_ID });
  mocks.findPackageRow.mockResolvedValue({ id: PACKAGE_ID });
  mocks.findEditorOverviewRow.mockResolvedValue(ROW);
});

describe('getHajjPackageOverview', () => {
  it('reads stays and flights in order, with the names an inactive hotel needs', async () => {
    const overview = await getHajjPackageOverview(REQUEST);

    expect(mocks.findEditorOverviewRow).toHaveBeenCalledWith(USER_CLIENT, TARGET);
    expect(overview.startDate).toBe('2027-05-05');
    expect(overview.stays.map((stay) => [stay.hotelName, stay.cityId, stay.cityName])).toEqual([
      ['Novotel', 'medina', 'Medina'],
      ['Voco', 'mekka', 'Mekka'],
    ]);
    expect(overview.flights[0]).toMatchObject({
      airlineId: AIRLINE,
      airlineName: 'Emirates',
      flightPrice: 6208,
      prices: { '4-persoons': 37903.18 },
      outbound: {
        departureAirportId: AIRPORT,
        departureAirportLabel: 'Amsterdam - Schiphol',
        departureTime: '15:25',
        arrivalDayOffset: 1,
      },
    });
  });

  it('is not found for a package of another organisation or season', async () => {
    mocks.findPackageRow.mockResolvedValue(null);

    await expect(getHajjPackageOverview(REQUEST)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.findEditorOverviewRow).not.toHaveBeenCalled();
  });
});

describe('saveHajjPackageOverview', () => {
  const save = (input: unknown = INPUT) =>
    saveHajjPackageOverview({ ...REQUEST, input, translate });

  it('saves everything in one call and answers with what is stored', async () => {
    const overview = await save();

    expect(mocks.saveOverview).toHaveBeenCalledTimes(1);
    expect(mocks.saveOverview).toHaveBeenCalledWith(USER_CLIENT, PACKAGE_ID, {
      p_start_date: '2027-05-05',
      p_end_date: null,
      p_stays: [{ accommodation_id: HOTEL, check_in_date: null, check_out_date: null }],
      p_flights: [
        {
          airline_id: AIRLINE,
          flight_price: null,
          note: 'Onder voorbehoud',
          outbound: {
            departure_airport_id: AIRPORT,
            arrival_airport_id: null,
            departure_time: '15:25',
            arrival_time: null,
            arrival_day_offset: 1,
          },
          return: {
            departure_airport_id: null,
            arrival_airport_id: null,
            departure_time: null,
            arrival_time: null,
            arrival_day_offset: 0,
          },
          prices: {
            '1-persoons': null,
            '2-persoons': null,
            '3-persoons': null,
            '4-persoons': 37903.18,
          },
        },
      ],
    });
    expect(overview.stays).toHaveLength(2);
  });

  it('saves nothing when a field is wrong', async () => {
    await expect(save({ ...INPUT, startDate: 'soon' })).rejects.toBeInstanceOf(ZodError);
    expect(mocks.saveOverview).not.toHaveBeenCalled();
  });

  it.each([
    ['TOO_MANY_STAYS', 'stays'],
    ['TOO_MANY_FLIGHTS', 'flights'],
    ['ACCOMMODATION_NOT_FOUND', 'stays'],
    ['AIRLINE_NOT_FOUND', 'flights'],
    ['AIRPORT_NOT_FOUND', 'flights'],
    ['INVALID_PAYLOAD', null],
  ])('turns %s of the database into a refusal for %s', async (code, field) => {
    mocks.saveOverview.mockRejectedValue(new HajjPackageRepositoryError('P0001', code));

    const failure = await save().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(HajjOverviewRejectedError);
    expect(failure).toMatchObject({ reason: code, field });
  });

  it.each([
    ['P0001', 'PACKAGE_NOT_FOUND', OrganizerNotFoundError],
    ['P0001', 'PACKAGE_TRIP_INVALID', HajjPackageTripError],
    ['42501', 'permission denied', HajjPackagePermissionError],
  ])('maps %s %s', async (sqlState, message, expected) => {
    mocks.saveOverview.mockRejectedValue(new HajjPackageRepositoryError(sqlState, message));

    await expect(save()).rejects.toBeInstanceOf(expected);
  });

  it('passes an unknown failure on', async () => {
    const unknown = new Error('network');
    mocks.saveOverview.mockRejectedValue(unknown);

    await expect(save()).rejects.toBe(unknown);
  });
});
