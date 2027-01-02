import { describe, expect, it } from 'vitest';

import { flight, SAME_DAY_LANDING } from './wizard-fixtures';

import type { FlightSegmentData } from '@/lib/types';

import {
  connectionDateOf,
  layoverMinutes,
  withFollowingSegmentDates,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/flight-journey';

// Card #853: a connecting flight starts on the day the previous flight lands.

const UNTIMED = { departure_time: '' };
const OUTBOUND_DATE = '2027-01-10';
const RETURN_DATE = '2027-01-20';

const NIGHT_FLIGHT = flight({
  flight_date: '2027-01-10',
  departure_time: '22:30',
  arrival_time: '05:10',
});

describe('date of a newly added connecting flight', () => {
  it('takes the departure date after a day flight', () => {
    expect(connectionDateOf(SAME_DAY_LANDING, UNTIMED, OUTBOUND_DATE)).toBe('2027-01-11');
  });

  it('takes the landing date after a night flight', () => {
    expect(connectionDateOf(NIGHT_FLIGHT, UNTIMED, OUTBOUND_DATE)).toBe('2027-01-11');
  });

  it('follows the airport time zones where the clock times would mislead', () => {
    const fromFarWest = flight({
      flight_date: '2027-01-10',
      departure_time: '10:00',
      departure_time_zone: 'America/Los_Angeles',
      arrival_time: '18:00',
      arrival_time_zone: 'Asia/Riyadh',
    });
    expect(connectionDateOf(fromFarWest, UNTIMED, OUTBOUND_DATE)).toBe('2027-01-11');
  });

  it('leaves the next day when its clock time has passed at the landing', () => {
    const evening = flight({
      flight_date: '2027-01-16',
      departure_time: '15:40',
      arrival_time: '23:25',
    });
    expect(connectionDateOf(evening, { departure_time: '01:40' }, OUTBOUND_DATE)).toBe(
      '2027-01-17',
    );
    expect(connectionDateOf(evening, { departure_time: '23:55' }, OUTBOUND_DATE)).toBe(
      '2027-01-16',
    );
  });

  it('takes the departure date of a previous flight without times', () => {
    const untimed = flight({ flight_date: '2027-01-12' });
    expect(connectionDateOf(untimed, UNTIMED, OUTBOUND_DATE)).toBe('2027-01-12');
  });

  it('counts from the trip date for a previous flight without its own date', () => {
    const undated = { ...NIGHT_FLIGHT, flight_date: '' };
    expect(connectionDateOf(undated, UNTIMED, RETURN_DATE)).toBe('2027-01-21');
  });
});

const OVERNIGHT_TIMES = { departure_time: '22:30', arrival_time: '05:10' };

interface SegmentEdit {
  index: number;
  patch: Partial<FlightSegmentData>;
}

function edit(journey: FlightSegmentData[], { index, patch }: SegmentEdit, tripDate: string) {
  const edited = journey.map((segment, i) => (i === index ? { ...segment, ...patch } : segment));
  return withFollowingSegmentDates(journey, edited, tripDate);
}

const datesOf = (journey: FlightSegmentData[]) => journey.map((segment) => segment.flight_date);

/** Segments added before any times are filled in: all on the first one's date. */
const addedFirst = (...dates: string[]) => dates.map((date) => flight({ flight_date: date }));

describe('dates of the following connecting flights after an edit', () => {
  it('moves the next segment when the first one turns out to fly overnight', () => {
    const journey = addedFirst('2027-01-10', '2027-01-10');
    const edited = edit(journey, { index: 0, patch: OVERNIGHT_TIMES }, OUTBOUND_DATE);
    expect(datesOf(edited)).toEqual(['2027-01-10', '2027-01-11']);
  });

  it('carries a segment that was on the next one along', () => {
    const journey = addedFirst('2027-01-10', '2027-01-10', '2027-01-10');
    const edited = edit(journey, { index: 0, patch: OVERNIGHT_TIMES }, OUTBOUND_DATE);
    expect(datesOf(edited)).toEqual(['2027-01-10', '2027-01-11', '2027-01-11']);
  });

  it('moves back when the first segment no longer flies overnight', () => {
    const journey = [NIGHT_FLIGHT, ...addedFirst('2027-01-11')];
    const edited = edit(journey, { index: 0, patch: { arrival_time: '23:50' } }, OUTBOUND_DATE);
    expect(datesOf(edited)).toEqual(['2027-01-10', '2027-01-10']);
  });

  it('leaves a date the organizer set, and every date derived from it', () => {
    const journey = addedFirst('2027-01-10', '2027-01-13', '2027-01-13');
    const edited = edit(journey, { index: 0, patch: OVERNIGHT_TIMES }, OUTBOUND_DATE);
    expect(datesOf(edited)).toEqual(['2027-01-10', '2027-01-13', '2027-01-13']);
  });

  it('moves a following segment with a changed date of the first one', () => {
    const journey = addedFirst('2027-01-10', '2027-01-10');
    const patch = { flight_date: '2027-01-12' };
    const edited = edit(journey, { index: 0, patch }, OUTBOUND_DATE);
    expect(datesOf(edited)).toEqual(['2027-01-12', '2027-01-12']);
  });

  it('follows an airport change that moves the landing to the next day', () => {
    const toRiyadh = flight({
      flight_date: '2027-01-10',
      departure_time: '10:00',
      departure_time_zone: 'Europe/Amsterdam',
      arrival_time: '18:00',
      arrival_time_zone: 'Asia/Riyadh',
    });
    const journey = [toRiyadh, ...addedFirst('2027-01-10')];
    const patch = { departure_time_zone: 'America/Los_Angeles' };
    const edited = edit(journey, { index: 0, patch }, OUTBOUND_DATE);
    expect(datesOf(edited)).toEqual(['2027-01-10', '2027-01-11']);
  });

  it('keeps the chosen date of an edited segment and lets the one after it follow', () => {
    const journey = addedFirst('2027-01-10', '2027-01-10', '2027-01-10');
    const patch = { flight_date: '2027-01-12' };
    const edited = edit(journey, { index: 1, patch }, OUTBOUND_DATE);
    expect(datesOf(edited)).toEqual(['2027-01-10', '2027-01-12', '2027-01-12']);
  });

  it('does the same on the return journey, counting from the trip end date', () => {
    const journey = addedFirst('', '2027-01-20', '2027-01-20');
    const edited = edit(journey, { index: 0, patch: OVERNIGHT_TIMES }, RETURN_DATE);
    expect(datesOf(edited)).toEqual(['', '2027-01-21', '2027-01-21']);
  });
});

describe('time between two flights', () => {
  const toJeddah = flight({
    flight_date: '2027-01-16',
    departure_time: '15:40',
    arrival_time: '23:25',
    arrival_time_zone: 'Asia/Riyadh',
  });
  const onward = flight({ flight_date: '2027-01-17', departure_time: '01:40' });

  it('counts over midnight', () => {
    expect(layoverMinutes(toJeddah, onward, OUTBOUND_DATE)).toBe(135);
  });

  it('counts in the zones of the airports', () => {
    const fromIstanbul = { ...onward, departure_time_zone: 'Asia/Dubai' };
    expect(layoverMinutes(toJeddah, fromIstanbul, OUTBOUND_DATE)).toBe(75);
  });

  it.each([
    ['a flight that leaves before the landing', { ...onward, flight_date: '2027-01-16' }],
    ['a flight without a time', { ...onward, departure_time: '' }],
  ])('is unknown for %s', (_case, next) => {
    expect(layoverMinutes(toJeddah, next, OUTBOUND_DATE)).toBeNull();
  });
});
