import { describe, expect, it } from 'vitest';

import { flight, SAME_DAY_LANDING } from './wizard-fixtures';

import { nextSegmentDate } from '@/app/dashboard/organisator/reizen/nieuw/wizard-logistics';

// Card #853: a connecting flight starts on the day the previous flight lands.

const OUTBOUND_DATE = '2027-01-10';
const RETURN_DATE = '2027-01-20';

const NIGHT_FLIGHT = flight({
  flight_date: '2027-01-10',
  departure_time: '22:30',
  arrival_time: '05:10',
});

describe('date of a newly added connecting flight', () => {
  it('takes the departure date after a day flight', () => {
    expect(nextSegmentDate([SAME_DAY_LANDING], OUTBOUND_DATE)).toBe('2027-01-11');
  });

  it('takes the landing date after a night flight', () => {
    expect(nextSegmentDate([NIGHT_FLIGHT], OUTBOUND_DATE)).toBe('2027-01-11');
  });

  it('follows the airport time zones where the clock times would mislead', () => {
    const fromFarWest = flight({
      flight_date: '2027-01-10',
      departure_time: '10:00',
      departure_time_zone: 'America/Los_Angeles',
      arrival_time: '18:00',
      arrival_time_zone: 'Asia/Riyadh',
    });
    expect(nextSegmentDate([fromFarWest], OUTBOUND_DATE)).toBe('2027-01-11');
  });

  it('counts from the last of the previous flights', () => {
    const later = { ...NIGHT_FLIGHT, flight_date: '2027-01-11' };
    expect(nextSegmentDate([NIGHT_FLIGHT, later], OUTBOUND_DATE)).toBe('2027-01-12');
  });

  it('takes the departure date of a previous flight without times', () => {
    const untimed = flight({ flight_date: '2027-01-12' });
    expect(nextSegmentDate([untimed], OUTBOUND_DATE)).toBe('2027-01-12');
  });

  it('counts from the trip date for a previous flight without its own date', () => {
    const undated = { ...NIGHT_FLIGHT, flight_date: '' };
    expect(nextSegmentDate([undated], RETURN_DATE)).toBe('2027-01-21');
  });

  it.each([OUTBOUND_DATE, RETURN_DATE])('takes the trip date %s without a flight', (tripDate) => {
    expect(nextSegmentDate([], tripDate)).toBe(tripDate);
  });
});
