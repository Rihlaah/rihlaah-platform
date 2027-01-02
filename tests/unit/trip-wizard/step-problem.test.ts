import { describe, expect, it } from 'vitest';

import { DEFAULT_TRIP_SCHEDULE_SETTINGS } from '@/lib/utils/trip-schedule-settings';

import { flight, stay, wizard } from './wizard-fixtures';

import type { TripCreationData } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-data';
import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';

import { defaultRoomTypes } from '@/app/dashboard/organisator/reizen/nieuw/domain/room-types';
import { firstProblem } from '@/app/dashboard/organisator/reizen/nieuw/domain/step-problem';
import { toLeadGuideId } from '@/app/dashboard/organisator/reizen/nieuw/domain/trip-payload';
import { plannedTrip } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-logistics';

// Card #853: what stops the organizer at each step.

const GUIDE_ID = '11111111-1111-4111-8111-111111111111';
const COMPLETE = flight({
  departure_airport_id: 'airport-1',
  arrival_airport_id: 'airport-2',
  airline_id: 'airline-1',
  flight_date: '2027-01-11',
  departure_time: '01:00',
  arrival_time: '04:00',
});

const complete: Partial<TripCreationData> = {
  heenvlucht: [COMPLETE],
  terugvlucht: [{ ...COMPLETE, flight_date: '2027-01-20' }],
  flight_numbers: { heen: 'sv 100', terug: 'SV100' },
};

const problemOf = (values: Partial<TripCreationData>, mode: RoomCountMode = 'from_bookings') =>
  firstProblem(
    { trip: plannedTrip(wizard({ ...complete, ...values }), DEFAULT_TRIP_SCHEDULE_SETTINGS), mode },
    'schedule',
  );

const roomTypes = (patch: Partial<ReturnType<typeof defaultRoomTypes>[number]>) =>
  defaultRoomTypes().map((type, index) => (index === 1 ? { ...type, ...patch } : type));

describe('firstProblem', () => {
  // Card #604: the guide is optional; prices can follow on the trip page.
  it('accepts a trip without a guide and without prices', () => {
    expect(problemOf({})).toBeNull();
    expect(problemOf({ lead_guide_id: GUIDE_ID })).toBeNull();
  });

  it.each([
    [
      'flight numbers that are not fetched',
      { flight_numbers: { heen: 'SV200', terug: 'SV100' } },
      'unfetchedFlights',
    ],
    [
      'a flight without an airport',
      { heenvlucht: [{ ...COMPLETE, arrival_airport_id: '' }] },
      'incompleteFlights',
    ],
    [
      'a return before the departure',
      { terugvlucht: [{ ...COMPLETE, flight_date: '2027-01-02' }] },
      'returnBeforeLanding',
    ],
    ['an empty name', { trip_name: '  ' }, 'missingName'],
  ])('stops at the flights for %s', (_case, values, problem) => {
    expect(problemOf(values)).toEqual({ step: 'flights', problem });
  });

  it.each([
    ['no city', { cities: [] }, 'incompleteStays'],
    ['a city without nights', { cities: [stay('Medina', 0), stay('Mekka', 5)] }, 'incompleteStays'],
    [
      'an upgrade row without a hotel',
      { cities: [{ ...stay('Mekka', 5), upgrade_hotel_name: '' }] },
      'incompleteStays',
    ],
    [
      'no transport between two cities',
      { transportModes: [{ mode: '' as const }] },
      'missingTransport',
    ],
  ])('stops at the stays for %s', (_case, values, problem) => {
    expect(problemOf(values)).toEqual({ step: 'stays', problem });
  });

  it('lets a trip with unassigned nights through', () => {
    expect(problemOf({ cities: [stay('Medina', 1), stay('Mekka', 1)] })).toBeNull();
  });

  it('asks for a room type, a usable price and, when fixed, the number of rooms', () => {
    const none = defaultRoomTypes().map((type) => ({ ...type, offered: false }));
    expect(problemOf({ room_types: none })?.problem).toBe('noRoomType');
    expect(problemOf({ room_types: roomTypes({ price: 'veel' }) })?.problem).toBe('invalidPrice');
    expect(problemOf({}, 'fixed')?.problem).toBe('missingRoomCount');
  });

  it('does not look at the price of a type that is not offered, or of a Hajj trip', () => {
    expect(problemOf({ room_types: roomTypes({ price: 'veel', offered: false }) })).toBeNull();
    expect(problemOf({ room_types: roomTypes({ price: 'veel' }), trip_type: 'hajj' })).toBeNull();
  });
});

describe('toLeadGuideId', () => {
  it('sends null for "Later kiezen"', () => {
    expect(toLeadGuideId('')).toBeNull();
  });

  it('sends the selected guide id', () => {
    expect(toLeadGuideId(GUIDE_ID)).toBe(GUIDE_ID);
  });
});
