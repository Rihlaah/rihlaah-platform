import { beforeEach, describe, expect, it } from 'vitest';

import { allocate } from '@/lib/services/room-assignment/room-matcher';

import {
  LEGACY_ROOM_TYPE_PLACES,
  makeBooking,
  makeRoom,
  makeRooms,
  resetCounters,
} from './fixtures/factories';
import {
  expectAllInvariants,
  expectNoneUnassigned,
  expectPilgrimsInSameRoom,
  pilgrimRoom,
} from './fixtures/invariants';

import type {
  AllocationOutcome,
  PilgrimForAssignment,
  RoomDefinition,
} from '@/lib/services/room-assignment/types';

function run(
  pilgrims: PilgrimForAssignment[],
  rooms: RoomDefinition[],
): {
  pilgrims: PilgrimForAssignment[];
  rooms: RoomDefinition[];
  allocation: AllocationOutcome;
} {
  const allocation = allocate({ pilgrims, rooms, roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });
  return { pilgrims, rooms, allocation };
}

describe('Business rules — TEST 01–16 (spec)', () => {
  beforeEach(resetCounters);

  it('TEST 01 — single man, 1-persoons', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false, room_type_booked: '1-persoons' },
    ]);
    const rooms = [makeRoom({ capacity: 1, room_type: '1-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expect(rooms[0].gender_type).toBe('Male');
  });

  it('TEST 02 — single woman, 1-persoons', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'female', co_bookers_together: false, room_type_booked: '1-persoons' },
    ]);
    const rooms = [makeRoom({ capacity: 1, room_type: '1-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expect(rooms[0].gender_type).toBe('Female');
  });

  it('TEST 03 — 2 men, TRUE, 2-persoons', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'male', co_bookers_together: true },
    ]);
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expectPilgrimsInSameRoom(
      ctx,
      pilgrims.map((p) => p.id),
    );
    expect(rooms[0].gender_type).toBe('Male');
  });

  it('TEST 04 — 2 women, TRUE, 2-persoons', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'female', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expectPilgrimsInSameRoom(
      ctx,
      pilgrims.map((p) => p.id),
    );
    expect(rooms[0].gender_type).toBe('Female');
  });

  it('TEST 05 — man + woman, TRUE, 2-persoons → Mixed room', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expectPilgrimsInSameRoom(
      ctx,
      pilgrims.map((p) => p.id),
    );
    expect(rooms[0].gender_type).toBe('Mixed');
  });

  it('TEST 06 — man + woman, FALSE, 2-persoons → different rooms', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'female', co_bookers_together: false },
    ]);
    const rooms = makeRooms([{ count: 2, capacity: 2 }]);
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expect(pilgrimRoom(ctx, pilgrims[0].id)?.id).not.toBe(pilgrimRoom(ctx, pilgrims[1].id)?.id);
  });

  it('TEST 07 — 2M + 2W, TRUE, 2-persoons → two mixed rooms', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'male', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const rooms = makeRooms([{ count: 2, capacity: 2 }]);
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    for (const room of rooms) {
      expect(room.gender_type).toBe('Mixed');
    }
  });

  it('TEST 08 — 2M + 2W, FALSE, 2-persoons → gender-separated rooms', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'male', co_bookers_together: false },
      { gender: 'female', co_bookers_together: false },
      { gender: 'female', co_bookers_together: false },
    ]);
    const rooms = makeRooms([{ count: 2, capacity: 2 }]);
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    const genders = new Set(rooms.map((room) => room.gender_type));
    expect(genders).toEqual(new Set(['Male', 'Female']));
  });

  it('TEST 09 — 2M + 1W, TRUE, 3-persoons → one room, Mixed', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true, room_type_booked: '3-persoons' },
      { gender: 'male', co_bookers_together: true, room_type_booked: '3-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '3-persoons' },
    ]);
    const rooms = [makeRoom({ capacity: 3, room_type: '3-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expectPilgrimsInSameRoom(
      ctx,
      pilgrims.map((p) => p.id),
    );
    expect(rooms[0].gender_type).toBe('Mixed');
  });

  it('TEST 10 — 2M + 2W, TRUE, 4-persoons → one room, Mixed', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'male', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '4-persoons' },
    ]);
    const rooms = [makeRoom({ capacity: 4, room_type: '4-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    expectPilgrimsInSameRoom(
      ctx,
      pilgrims.map((p) => p.id),
    );
    expect(rooms[0].gender_type).toBe('Mixed');
  });

  it('TEST 11 — booked type unavailable → pilgrim unassigned', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false, room_type_booked: '2-persoons' },
    ]);
    const rooms = [makeRoom({ capacity: 4, room_type: '4-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expect(ctx.allocation.unassigned).toHaveLength(1);
    expect(ctx.allocation.unassigned[0].reason_code).toBe('NO_ROOM_OF_TYPE');
  });

  it('TEST 12 — TRUE booking blocks intermingling', () => {
    const cohort = makeBooking('B-TRUE', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'male', co_bookers_together: true },
    ]);
    const lone = makeBooking('B-OTHER', [{ gender: 'male', co_bookers_together: false }]);
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const ctx = run([...cohort, ...lone], rooms);
    expectAllInvariants(ctx);
    expect(rooms[0].occupants.map((o) => o.id).sort()).toEqual(cohort.map((p) => p.id).sort());
    expect(ctx.allocation.unassigned).toHaveLength(1);
    expect(ctx.allocation.unassigned[0].pilgrim_id).toBe(lone[0].id);
  });

  it('TEST 13 — cross-booking remainder fill (FALSE+FALSE, same gender)', () => {
    const b1 = makeBooking('B-06', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'female', co_bookers_together: false },
    ]);
    const b2 = makeBooking('B-12', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'female', co_bookers_together: false },
    ]);
    const rooms = makeRooms([{ count: 2, capacity: 2 }]);
    const ctx = run([...b1, ...b2], rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
    const genders = new Set(rooms.map((room) => room.gender_type));
    expect(genders).toEqual(new Set(['Male', 'Female']));
  });

  it('TEST 14 — NULL room_type_booked → defaults to 2-persoons', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false, room_type_booked: '' },
    ]);
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
  });

  it('TEST 15 — rerun yields equivalent assignments (deterministic)', () => {
    const pilgrims = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const first = run(pilgrims, [makeRoom({ capacity: 2, room_type: '2-persoons' })]).allocation;
    resetCounters();
    const pilgrims2 = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const second = run(pilgrims2, [makeRoom({ capacity: 2, room_type: '2-persoons' })]).allocation;
    expect(second.assignments.length).toBe(first.assignments.length);
  });

  it('TEST 16 — full integration: all standard rule combinations together', () => {
    const b01 = makeBooking('B01', [
      { gender: 'male', co_bookers_together: false, room_type_booked: '1-persoons' },
    ]);
    const b02 = makeBooking('B02', [
      { gender: 'female', co_bookers_together: false, room_type_booked: '1-persoons' },
    ]);
    const b03 = makeBooking('B03', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'male', co_bookers_together: true },
    ]);
    const b04 = makeBooking('B04', [
      { gender: 'female', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const b05 = makeBooking('B05', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const b06 = makeBooking('B06', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'female', co_bookers_together: false },
    ]);
    const b09 = makeBooking('B09', [
      { gender: 'male', co_bookers_together: true, room_type_booked: '3-persoons' },
      { gender: 'male', co_bookers_together: true, room_type_booked: '3-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '3-persoons' },
    ]);
    const b10 = makeBooking('B10', [
      { gender: 'male', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'male', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '4-persoons' },
    ]);
    const rooms = [
      makeRoom({ capacity: 1, room_type: '1-persoons' }),
      makeRoom({ capacity: 1, room_type: '1-persoons' }),
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
      makeRoom({ capacity: 2, room_type: '2-persoons' }),
      makeRoom({ capacity: 3, room_type: '3-persoons' }),
      makeRoom({ capacity: 4, room_type: '4-persoons' }),
    ];
    const pilgrims = [...b01, ...b02, ...b03, ...b04, ...b05, ...b06, ...b09, ...b10];
    const ctx = run(pilgrims, rooms);
    expectAllInvariants(ctx);
    expectNoneUnassigned(ctx);
  });
});
