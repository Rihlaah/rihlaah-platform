import { beforeEach, describe, expect, it } from 'vitest';

import { allocate, attachBabiesToBookingRooms } from '@/lib/services/room-assignment/room-matcher';

import {
  LEGACY_ROOM_TYPE_PLACES,
  makeBooking,
  makePilgrim,
  makeRoom,
  makeRooms,
  resetCounters,
} from './fixtures/factories';
import {
  expectAllInvariants,
  expectNoneUnassigned,
  expectPilgrimsInSameRoom,
} from './fixtures/invariants';

import type {
  AllocationOutcome,
  PilgrimForAssignment,
  RoomDefinition,
} from '@/lib/services/room-assignment/types';

function allocateLegacy(
  pilgrims: PilgrimForAssignment[],
  rooms: RoomDefinition[],
): AllocationOutcome {
  return allocate({ pilgrims, rooms, roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });
}

describe('Edge cases', () => {
  beforeEach(resetCounters);

  it('handles empty pilgrim list', () => {
    const allocation = allocateLegacy([], [makeRoom({ capacity: 2, room_type: '2-persoons' })]);
    expect(allocation.assignments).toEqual([]);
    expect(allocation.unassigned).toEqual([]);
  });

  it('handles empty room list', () => {
    const pilgrims = makeBooking('B1', [{ gender: 'male', co_bookers_together: false }]);
    const allocation = allocateLegacy(pilgrims, []);
    expect(allocation.assignments).toEqual([]);
    expect(allocation.unassigned).toHaveLength(1);
    expect(allocation.unassigned[0].reason_code).toBe('NO_ROOM_OF_TYPE');
  });

  it('marks overflow pilgrims unassigned with CAPACITY_EXHAUSTED', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'male', co_bookers_together: false },
      { gender: 'male', co_bookers_together: false },
    ]);
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const allocation = allocateLegacy(pilgrims, rooms);
    const codes = allocation.unassigned.map((reason) => reason.reason_code);
    expect(codes).toContain('CAPACITY_EXHAUSTED');
  });

  it('treats a blank room_type_booked as no room-type preference', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'female', co_bookers_together: false, room_type_booked: '' },
    ]);
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const allocation = allocateLegacy(pilgrims, rooms);
    expect(allocation.assignments).toHaveLength(1);
  });

  it('handles NULL booking_number with unknown_<id> fallback', () => {
    const orphan = makePilgrim({ booking_number: '', gender: 'male', co_bookers_together: false });
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const allocation = allocateLegacy([orphan], rooms);
    expect(allocation.assignments).toHaveLength(1);
  });

  it('keeps a booking together when it exceeds room capacity by chunking into same-booking-only rooms', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'male', co_bookers_together: true },
      { gender: 'male', co_bookers_together: true },
      { gender: 'male', co_bookers_together: true },
    ]);
    const rooms = makeRooms([{ count: 3, capacity: 2 }]);
    const ctx = { pilgrims, rooms, allocation: allocateLegacy(pilgrims, rooms) };
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    const occupiedRooms = rooms.filter((room) => room.occupants.length > 0);
    expect(occupiedRooms).toHaveLength(2);
    for (const room of occupiedRooms) {
      const bookings = new Set(room.occupants.map((o) => o.booking_number));
      expect(bookings.size).toBe(1);
    }
  });

  it('fits a booking equal to room capacity in a single room', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'male', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '4-persoons' },
    ]);
    const rooms = [makeRoom({ capacity: 4, room_type: '4-persoons' })];
    const ctx = { pilgrims, rooms, allocation: allocateLegacy(pilgrims, rooms) };
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expectPilgrimsInSameRoom(
      ctx,
      pilgrims.map((p) => p.id),
    );
  });

  it('respects pre-locked gender_type on a room', () => {
    const pilgrims = makeBooking('B1', [{ gender: 'female', co_bookers_together: false }]);
    const rooms = [
      makeRoom({ capacity: 2, room_type: '2-persoons', gender_type: 'Male' }),
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
    ];
    const allocation = allocateLegacy(pilgrims, rooms);
    expect(rooms[0].occupants).toHaveLength(0);
    expect(rooms[1].occupants).toHaveLength(1);
    expect(allocation.unassigned).toEqual([]);
  });

  it('reports BOOKING_EXCLUSIVITY_CONFLICT when remaining rooms are TRUE-locked', () => {
    const cohort = makeBooking('B-TRUE', [{ gender: 'male', co_bookers_together: true }]);
    const outsider = makeBooking('B-OUT', [{ gender: 'male', co_bookers_together: false }]);
    const room = makeRoom({ capacity: 2, room_type: '2-persoons' });
    const pilgrims = [...cohort, ...outsider];
    const allocation = allocateLegacy(pilgrims, [room]);
    expect(allocation.unassigned).toHaveLength(1);
    expect(allocation.unassigned[0].reason_code).toBe('BOOKING_EXCLUSIVITY_CONFLICT');
  });

  it('reports GENDER_LOCK_CONFLICT when the only available room is gender-mismatched', () => {
    const room = makeRoom({ capacity: 2, room_type: '2-persoons', gender_type: 'Female' });
    const pilgrims = makeBooking('B1', [{ gender: 'male', co_bookers_together: false }]);
    const allocation = allocateLegacy(pilgrims, [room]);
    expect(allocation.unassigned).toHaveLength(1);
    expect(allocation.unassigned[0].reason_code).toBe('GENDER_LOCK_CONFLICT');
  });

  it('attaches babies to their booking room without consuming a seat', () => {
    const parent = makePilgrim({ booking_number: 'B1', gender: 'male', co_bookers_together: true });
    const baby = makePilgrim({ booking_number: 'B1', room_type_booked: '' });
    const room = makeRoom({ capacity: 1, room_type: '1-persoons' });
    parent.room_type_booked = '1-persoons';
    const allocation = allocateLegacy([parent], [room]);
    attachBabiesToBookingRooms([baby], allocation, [parent, baby]);
    const babyAssignment = allocation.assignments.find((a) => a.pilgrim_id === baby.id);
    expect(babyAssignment?.room_availability_id).toBe(room.id);
  });
});
