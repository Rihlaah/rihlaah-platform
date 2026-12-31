import { describe, expect, it } from 'vitest';

import { createHajjPackageOverviewSchema } from '@/lib/validations/hajj-package-overview.schema';

// What the organiser's overview editor saves: period, hotel stays and flight options of one package.

const HOTEL = '11111111-1111-4111-8111-111111111111';
const AIRLINE = '22222222-2222-4222-8222-222222222222';
const AIRPORT = '33333333-3333-4333-8333-333333333333';

const LEG = {
  departureAirportId: AIRPORT,
  arrivalAirportId: '',
  departureTime: '15:25',
  arrivalTime: '',
  arrivalDayOffset: '1',
};
const STAY = { accommodationId: HOTEL, checkInDate: '2027-05-05', checkOutDate: '' };
const FLIGHT = {
  airlineId: AIRLINE,
  flightPrice: '6208',
  note: '  ',
  outbound: LEG,
  return: { ...LEG, departureAirportId: '', departureTime: '', arrivalDayOffset: '0' },
  prices: { '4-persoons': '37.903,18', '3-persoons': '' },
};
const INPUT = { startDate: '2027-05-05', endDate: '', stays: [STAY], flights: [FLIGHT] };

const schema = createHajjPackageOverviewSchema((key) => key);

function issuesOf(input: unknown): Record<string, string> {
  const result = schema.safeParse(input);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]));
}

const LONGEST_NOTE = 200;

describe('createHajjPackageOverviewSchema', () => {
  it('reads the typed texts as dates, times, numbers and nothing', () => {
    const data = schema.parse(INPUT);

    expect(data.endDate).toBeNull();
    expect(data.stays).toEqual([{ ...STAY, checkOutDate: null }]);
    expect(data.flights[0]).toMatchObject({
      flightPrice: 6208,
      note: null,
      outbound: {
        departureAirportId: AIRPORT,
        arrivalAirportId: null,
        departureTime: '15:25',
        arrivalTime: null,
        arrivalDayOffset: 1,
      },
      prices: { '4-persoons': 37903.18, '3-persoons': null, '2-persoons': null },
    });
  });

  it('accepts a package without any hotel or flight', () => {
    expect(issuesOf({ startDate: '', endDate: '', stays: [], flights: [] })).toEqual({});
  });

  it('points at the field that is wrong', () => {
    const issues = issuesOf({
      ...INPUT,
      startDate: '2027-02-30',
      stays: [{ ...STAY, accommodationId: '', checkOutDate: '2027-05-01' }],
      flights: [
        {
          ...FLIGHT,
          airlineId: '',
          flightPrice: '-1',
          note: 'x'.repeat(LONGEST_NOTE + 1),
          outbound: { ...LEG, departureTime: '25:00', arrivalDayOffset: '3' },
          prices: { '4-persoons': 'veel' },
        },
      ],
    });

    expect(issues).toEqual({
      startDate: 'date',
      'stays.0.accommodationId': 'hotel',
      'stays.0.checkOutDate': 'dateOrder',
      'flights.0.airlineId': 'airline',
      'flights.0.flightPrice': 'amount',
      'flights.0.note': 'note',
      'flights.0.outbound.departureTime': 'time',
      'flights.0.outbound.arrivalDayOffset': 'dayOffset',
      'flights.0.prices.4-persoons': 'amount',
    });
  });

  it('refuses an end of the period before its start', () => {
    expect(issuesOf({ ...INPUT, endDate: '2027-05-01' })).toEqual({ endDate: 'dateOrder' });
  });

  it('keeps at most 6 stays and 4 flight options', () => {
    const issues = issuesOf({
      ...INPUT,
      stays: Array.from({ length: 7 }, () => STAY),
      flights: Array.from({ length: 5 }, () => FLIGHT),
    });

    expect(issues).toEqual({ stays: 'tooManyStays', flights: 'tooManyFlights' });
  });

  it('refuses keys it does not know', () => {
    expect(schema.safeParse({ ...INPUT, organizationId: 'x' }).success).toBe(false);
    const stays = [{ ...STAY, cityId: 'x' }];
    expect(schema.safeParse({ ...INPUT, stays }).success).toBe(false);
  });
});
