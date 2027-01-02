import { describe, expect, it } from 'vitest';

import { flight } from './wizard-fixtures';

import {
  hasFlights,
  withDepartureDate,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/flight-journey';

const TO_JEDDAH = { departure_time: '15:40', arrival_time: '23:25' };
const TO_MEDINA = { departure_time: '01:40', arrival_time: '02:40' };

describe('withDepartureDate', () => {
  it('moves every flight by the same number of days', () => {
    const journey = [
      flight({ ...TO_JEDDAH, flight_date: '2027-01-16' }),
      flight({ ...TO_MEDINA, flight_date: '2027-01-17' }),
    ];

    const dates = withDepartureDate(journey, '2027-02-27').map((segment) => segment.flight_date);

    expect(dates).toEqual(['2027-02-27', '2027-02-28']);
  });

  it('puts a connection after the landing when no flight had a date yet', () => {
    const journey = [flight(TO_JEDDAH), flight(TO_MEDINA)];

    const dates = withDepartureDate(journey, '2027-01-16').map((segment) => segment.flight_date);

    expect(dates).toEqual(['2027-01-16', '2027-01-17']);
  });
});

describe('hasFlights', () => {
  it('is false for the empty flight a new trip starts with', () => {
    expect(hasFlights([flight({ flight_number: '' })])).toBe(false);
    expect(hasFlights([flight({})])).toBe(true);
  });
});
