import { beforeEach, describe, expect, it } from 'vitest';

import { allocate } from '@/lib/services/room-assignment/room-matcher';

import {
  LEGACY_ROOM_TYPE_PLACES,
  makeBooking,
  makeRoom,
  NO_ROOM_TYPE_PLACES,
  resetCounters,
} from './fixtures/factories';
import { expectAllInvariants, expectNoneUnassigned } from './fixtures/invariants';

import type { PilgrimForAssignment } from '@/lib/services/room-assignment/types';

const FAMILY_ROOM = 'Familiekamer';

function together(count: number, roomType: string): PilgrimForAssignment[] {
  const members = Array.from({ length: count }, () => ({
    gender: 'male' as const,
    co_bookers_together: true,
  }));
  return makeBooking('B1', members, { room_type_booked: roomType });
}

describe('Room-type places as allocation input', () => {
  beforeEach(resetCounters);

  it('allocates a 3-persoons type on its stored places', () => {
    const pilgrims = together(3, '3-persoons');
    const rooms = [makeRoom({ capacity: 3, room_type: '3-persoons' })];
    const allocation = allocate({
      pilgrims,
      rooms,
      roomTypePlaces: { '3-persoons': 3 },
    });

    expectAllInvariants({ pilgrims, rooms, allocation });
    expectNoneUnassigned({ pilgrims, rooms, allocation });
    expect(rooms[0].occupants).toHaveLength(3);
  });

  it('allocates a room type whose name carries no number', () => {
    const pilgrims = together(5, FAMILY_ROOM);
    const rooms = [makeRoom({ capacity: 5, room_type: FAMILY_ROOM })];
    const allocation = allocate({
      pilgrims,
      rooms,
      roomTypePlaces: { [FAMILY_ROOM]: 5 },
    });

    expectAllInvariants({ pilgrims, rooms, allocation });
    expectNoneUnassigned({ pilgrims, rooms, allocation });
    expect(rooms[0].occupants).toHaveLength(5);
  });

  it('chunks a numberless room type larger than its places across rooms', () => {
    const pilgrims = together(6, FAMILY_ROOM);
    const rooms = [
      makeRoom({ capacity: 5, room_type: FAMILY_ROOM }),
      makeRoom({ capacity: 5, room_type: FAMILY_ROOM }),
    ];
    const allocation = allocate({
      pilgrims,
      rooms,
      roomTypePlaces: { [FAMILY_ROOM]: 5 },
    });

    expectAllInvariants({ pilgrims, rooms, allocation });
    expectNoneUnassigned({ pilgrims, rooms, allocation });
    expect(rooms.map((room) => room.occupants.length)).toEqual([5, 1]);
  });

  it('chunks on the stored places, not on the largest matching room', () => {
    const pilgrims = together(5, FAMILY_ROOM);
    const rooms = [
      makeRoom({ room_number: '001', capacity: 4, room_type: FAMILY_ROOM }),
      makeRoom({ room_number: '002', capacity: 6, room_type: FAMILY_ROOM }),
    ];
    const allocation = allocate({
      pilgrims,
      rooms,
      roomTypePlaces: { [FAMILY_ROOM]: 4 },
    });

    expectAllInvariants({ pilgrims, rooms, allocation });
    expectNoneUnassigned({ pilgrims, rooms, allocation });
    expect(rooms.map((room) => room.occupants.length)).toEqual([4, 1]);
  });

  it('falls back to the largest matching room when no places are stored', () => {
    const pilgrims = together(5, FAMILY_ROOM);
    const rooms = [
      makeRoom({ room_number: '001', capacity: 4, room_type: FAMILY_ROOM }),
      makeRoom({ room_number: '002', capacity: 6, room_type: FAMILY_ROOM }),
    ];
    const allocation = allocate({ pilgrims, rooms, roomTypePlaces: NO_ROOM_TYPE_PLACES });

    expectAllInvariants({ pilgrims, rooms, allocation });
    expectNoneUnassigned({ pilgrims, rooms, allocation });
    expect(rooms.map((room) => room.occupants.length)).toEqual([0, 5]);
  });

  it('falls back to a single place when neither places nor matching rooms exist', () => {
    const pilgrims = together(2, 'Suite');
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const allocation = allocate({ pilgrims, rooms, roomTypePlaces: NO_ROOM_TYPE_PLACES });

    expect(allocation.assignments).toEqual([]);
    expect(allocation.unassigned.map((reason) => reason.reason_code)).toEqual([
      'NO_ROOM_OF_TYPE',
      'NO_ROOM_OF_TYPE',
    ]);
  });

  it('places a pilgrim without a booked type into any room type', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'female', co_bookers_together: false, room_type_booked: '' },
    ]);
    const rooms = [makeRoom({ capacity: 4, room_type: '4-persoons' })];
    const allocation = allocate({ pilgrims, rooms, roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });

    expectAllInvariants({ pilgrims, rooms, allocation });
    expect(allocation.assignments).toHaveLength(1);
  });

  it('keeps a legacy 2-persoons booking on its backfilled places', () => {
    const pilgrims = together(4, '2-persoons');
    const rooms = [
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
    ];
    const allocation = allocate({ pilgrims, rooms, roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });

    expectAllInvariants({ pilgrims, rooms, allocation });
    expectNoneUnassigned({ pilgrims, rooms, allocation });
    expect(rooms.map((room) => room.occupants.length)).toEqual([2, 2]);
  });
});
