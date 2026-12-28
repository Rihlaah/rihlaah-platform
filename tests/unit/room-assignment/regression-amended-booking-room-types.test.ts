import { beforeEach, describe, expect, it } from 'vitest';

import { allocate, buildCohesionUnits } from '@/lib/services/room-assignment/room-matcher';

import {
  LEGACY_ROOM_TYPE_PLACES,
  makeBooking,
  makeRooms,
  resetCounters,
} from './fixtures/factories';
import { expectAllInvariants, expectPilgrimsInSameRoom, pilgrimRoom } from './fixtures/invariants';

// Card #650 (umrah-travel-2026672): an amendment added Ilyas with a single room to a
// booking where Yassin and Samira share a double. The whole booking took the room type
// of its first person, so all three ended up in singles.
function amendedBooking() {
  return makeBooking('umrah-travel-2026672', [
    { id: 'ilyas', last_name: 'Bakkali', gender: 'male', room_type_booked: '1-persoons' },
    { id: 'yassin', last_name: 'Bakkali', gender: 'male', room_type_booked: '2-persoons' },
    { id: 'samira', last_name: 'Bakkali', gender: 'female', room_type_booked: '2-persoons' },
  ]);
}

describe('Regression — a booking with several booked room types (#650)', () => {
  beforeEach(resetCounters);

  it('makes one cohesion unit per booked room type', () => {
    const units = buildCohesionUnits(amendedBooking());

    expect(units.map((unit) => [unit.booked_type, unit.pilgrims.length])).toEqual([
      ['2-persoons', 2],
      ['1-persoons', 1],
    ]);
  });

  it('keeps the couple together in their double and gives the new person a single', () => {
    const pilgrims = amendedBooking();
    const rooms = makeRooms([
      { count: 5, capacity: 1 },
      { count: 5, capacity: 2 },
    ]);

    const allocation = allocate({ pilgrims, rooms, roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });
    const ctx = { pilgrims, rooms, allocation };

    expectPilgrimsInSameRoom(ctx, ['yassin', 'samira']);
    expect(pilgrimRoom(ctx, 'yassin')?.room_type).toBe('2-persoons');
    expect(pilgrimRoom(ctx, 'ilyas')?.room_type).toBe('1-persoons');
    expect(allocation.unassigned).toEqual([]);
    expectAllInvariants(ctx);
  });
});
