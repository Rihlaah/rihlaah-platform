import { beforeEach, describe, expect, it } from 'vitest';

import {
  allocate,
  attachBabiesToBookingRooms,
  buildCohesionUnits,
  fillBetweenBookings,
  fillWithinBooking,
  placeUnits,
} from '@/lib/services/room-assignment/room-matcher';

import {
  LEGACY_ROOM_TYPE_PLACES,
  makeBooking,
  makePilgrim,
  makeRoom,
  resetCounters,
} from './fixtures/factories';

import type { AssignmentResult } from '@/lib/services/room-assignment/types';

describe('placeUnits', () => {
  beforeEach(resetCounters);

  it('places a small co-bookers-together booking into one room', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const units = buildCohesionUnits(booking);
    const room = makeRoom({ capacity: 2, room_type: '2-persoons' });
    const results: AssignmentResult[] = [];
    const unplaced = placeUnits({
      units,
      rooms: [room],
      results,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    expect(unplaced).toEqual([]);
    expect(results).toHaveLength(2);
    expect(room.occupants.map((o) => o.id).sort()).toEqual(booking.map((p) => p.id).sort());
  });

  it('chunks a booking larger than room capacity into multiple rooms (same booking only)', () => {
    const booking = makeBooking(
      'B1',
      [
        { gender: 'male', co_bookers_together: true },
        { gender: 'male', co_bookers_together: true },
        { gender: 'male', co_bookers_together: true },
        { gender: 'male', co_bookers_together: true },
      ],
      { room_type_booked: '2-persoons' },
    );
    const units = buildCohesionUnits(booking);
    const rooms = [
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
    ];
    const results: AssignmentResult[] = [];
    const unplaced = placeUnits({ units, rooms, results, roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });
    expect(unplaced).toEqual([]);
    expect(rooms.every((room) => room.occupants.length === 2)).toBe(true);
    for (const room of rooms) {
      const bookings = new Set(room.occupants.map((o) => o.booking_number));
      expect(bookings.size).toBe(1);
    }
  });

  it('reports unplaced units when no compatible room exists', () => {
    const booking = makeBooking('B1', [
      { co_bookers_together: true, room_type_booked: '4-persoons' },
    ]);
    const units = buildCohesionUnits(booking);
    const room = makeRoom({ capacity: 2, room_type: '2-persoons' });
    const results: AssignmentResult[] = [];
    const unplaced = placeUnits({
      units,
      rooms: [room],
      results,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    expect(unplaced).toHaveLength(1);
    expect(results).toHaveLength(0);
  });
});

describe('fillWithinBooking', () => {
  beforeEach(resetCounters);

  it('places a remainder into an existing room with the same booking', () => {
    const placed = makePilgrim({
      booking_number: 'B1',
      gender: 'male',
      co_bookers_together: true,
      room_type_booked: '3-persoons',
    });
    const remainder = makePilgrim({
      booking_number: 'B1',
      gender: 'male',
      co_bookers_together: true,
      room_type_booked: '3-persoons',
    });
    const room = makeRoom({
      capacity: 3,
      room_type: '3-persoons',
      occupants: [placed],
      gender_type: 'Male',
    });
    const results: AssignmentResult[] = [];
    const left = fillWithinBooking([remainder], [room], results);
    expect(left).toEqual([]);
    expect(results).toHaveLength(1);
    expect(room.occupants).toHaveLength(2);
  });

  it('does not place into a room with a different booking', () => {
    const placed = makePilgrim({
      booking_number: 'OTHER',
      gender: 'male',
      co_bookers_together: false,
    });
    const remainder = makePilgrim({
      booking_number: 'B1',
      gender: 'male',
      co_bookers_together: true,
    });
    const room = makeRoom({
      capacity: 3,
      room_type: '3-persoons',
      occupants: [placed],
      gender_type: 'Male',
    });
    const results: AssignmentResult[] = [];
    const left = fillWithinBooking([remainder], [room], results);
    expect(left).toHaveLength(1);
  });
});

describe('fillBetweenBookings', () => {
  beforeEach(resetCounters);

  it('matches a FALSE-flag pilgrim with a FALSE-flag occupant of the same gender', () => {
    const occupant = makePilgrim({
      booking_number: 'B1',
      gender: 'male',
      co_bookers_together: false,
    });
    const newcomer = makePilgrim({
      booking_number: 'B2',
      gender: 'male',
      co_bookers_together: false,
    });
    const room = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      occupants: [occupant],
      gender_type: 'Male',
    });
    const results: AssignmentResult[] = [];
    const left = fillBetweenBookings([newcomer], [room], results);
    expect(left).toEqual([]);
    expect(room.occupants).toHaveLength(2);
  });

  it('refuses to mix a TRUE-flag newcomer with any other booking', () => {
    const occupant = makePilgrim({
      booking_number: 'B1',
      gender: 'male',
      co_bookers_together: false,
    });
    const newcomer = makePilgrim({
      booking_number: 'B2',
      gender: 'male',
      co_bookers_together: true,
    });
    const room = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      occupants: [occupant],
      gender_type: 'Male',
    });
    const results: AssignmentResult[] = [];
    const left = fillBetweenBookings([newcomer], [room], results);
    expect(left).toHaveLength(1);
  });

  it('refuses to add to a room with a TRUE-flag occupant', () => {
    const occupant = makePilgrim({
      booking_number: 'B1',
      gender: 'male',
      co_bookers_together: true,
    });
    const newcomer = makePilgrim({
      booking_number: 'B2',
      gender: 'male',
      co_bookers_together: false,
    });
    const room = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      occupants: [occupant],
      gender_type: 'Male',
    });
    const results: AssignmentResult[] = [];
    const left = fillBetweenBookings([newcomer], [room], results);
    expect(left).toHaveLength(1);
  });

  it('refuses opposite-gender cross-booking matches', () => {
    const occupant = makePilgrim({
      booking_number: 'B1',
      gender: 'male',
      co_bookers_together: false,
    });
    const newcomer = makePilgrim({
      booking_number: 'B2',
      gender: 'female',
      co_bookers_together: false,
    });
    const room = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      occupants: [occupant],
      gender_type: 'Male',
    });
    const results: AssignmentResult[] = [];
    const left = fillBetweenBookings([newcomer], [room], results);
    expect(left).toHaveLength(1);
  });
});

describe('attachBabiesToBookingRooms', () => {
  beforeEach(resetCounters);

  it('attaches babies to their booking room without consuming capacity', () => {
    const parent = makePilgrim({ booking_number: 'B1', gender: 'male', co_bookers_together: true });
    const baby = makePilgrim({ booking_number: 'B1', room_type_booked: '' });
    const room = makeRoom({ capacity: 2, room_type: '2-persoons' });
    const outcome = allocate({
      pilgrims: [parent],
      rooms: [room],
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    attachBabiesToBookingRooms([baby], outcome, [parent, baby]);
    const babyAssignment = outcome.assignments.find((a) => a.pilgrim_id === baby.id);
    expect(babyAssignment?.room_availability_id).toBe(room.id);
  });

  it('skips babies whose booking has no placed adult', () => {
    const baby = makePilgrim({ booking_number: 'NOPE', room_type_booked: '' });
    const outcome = allocate({ pilgrims: [], rooms: [], roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });
    attachBabiesToBookingRooms([baby], outcome, [baby]);
    expect(outcome.assignments).toHaveLength(0);
  });
});
