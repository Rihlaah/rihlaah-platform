import { describe, expect, it } from 'vitest';

import {
  emptyFlightValues,
  toOverviewBody,
  toOverviewFormValues,
} from '@/lib/services/hajj-overview-editor/overview-form-values';
import { createHajjPackageOverviewSchema } from '@/lib/validations/hajj-package-overview.schema';

import type { HajjOverviewEditorRecord } from '@/lib/services/hajj-overview-editor/overview-editor-types';

// What the editor's inputs hold, and what they send.

const HOTEL = '11111111-1111-4111-8111-111111111111';
const AIRLINE = '22222222-2222-4222-8222-222222222222';

const LEG = {
  departureAirportId: null,
  departureAirportLabel: null,
  arrivalAirportId: null,
  arrivalAirportLabel: null,
  departureTime: null,
  arrivalTime: null,
  arrivalDayOffset: 0,
};

const RECORD: HajjOverviewEditorRecord = {
  startDate: '2027-05-07',
  endDate: null,
  stays: [
    {
      accommodationId: HOTEL,
      hotelName: 'Anjum',
      cityId: 'mekka',
      cityName: 'Mekka',
      checkInDate: null,
      checkOutDate: '2027-05-21',
    },
  ],
  flights: [
    {
      airlineId: AIRLINE,
      airlineName: 'EgyptAir',
      flightPrice: null,
      note: null,
      outbound: { ...LEG, departureTime: '15:40', arrivalDayOffset: 1 },
      return: LEG,
      prices: { '4-persoons': 49096.87, '2-persoons': 63168.3 },
    },
  ],
};

const toText = (amount: number) => String(amount).replace('.', ',');

describe('toOverviewFormValues', () => {
  it('turns every empty value into an empty input and writes amounts as given', () => {
    const values = toOverviewFormValues(RECORD, toText);

    expect(values.endDate).toBe('');
    expect(values.flights[0]).toMatchObject({
      flightPrice: '',
      note: '',
      outbound: { departureTime: '15:40', departureAirportId: '', arrivalDayOffset: '1' },
      prices: { '4-persoons': '49096,87', '3-persoons': '', '2-persoons': '63168,3' },
    });
  });
});

describe('toOverviewBody', () => {
  it('sends a body the API accepts, with prices of the offered room types only', () => {
    const body = toOverviewBody(toOverviewFormValues(RECORD, toText), ['4-persoons', '3-persoons']);
    const parsed = createHajjPackageOverviewSchema((key) => key).parse(body);

    expect(parsed.stays).toEqual([
      { accommodationId: HOTEL, checkInDate: null, checkOutDate: '2027-05-21' },
    ]);
    expect(parsed.flights[0].prices).toEqual({
      '1-persoons': null,
      '2-persoons': null,
      '3-persoons': null,
      '4-persoons': 49096.87,
    });
    expect(Object.keys(body.flights[0].prices)).toEqual(['4-persoons', '3-persoons']);
  });

  it('starts a new flight option empty, arriving the same day', () => {
    const body = toOverviewBody(
      { startDate: '', endDate: '', stays: [], flights: [emptyFlightValues()] },
      ['4-persoons'],
    );

    expect(body.flights[0]).toMatchObject({ airlineId: '', outbound: { arrivalDayOffset: '0' } });
  });
});
