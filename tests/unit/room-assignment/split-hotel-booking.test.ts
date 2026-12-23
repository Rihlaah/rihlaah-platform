import { beforeEach, describe, expect, it } from 'vitest';

import { planHotelRun } from '@/lib/services/room-assignment/hotel-stays';
import { attachBabiesBesideKept } from '@/lib/services/room-assignment/kept-room-occupants';
import { allocate, attachBabiesToBookingRooms } from '@/lib/services/room-assignment/room-matcher';

import {
  LEGACY_ROOM_TYPE_PLACES,
  makeBooking,
  makeRoom,
  resetCounters,
} from './fixtures/factories';
import { expectAllInvariants } from './fixtures/invariants';

import type { PilgrimStay } from '@/lib/services/room-assignment/hotel-stays';
import type { PilgrimForAssignment } from '@/lib/services/room-assignment/types';

const VOCO = 'voco';
const ADDRESS = 'address';
const TRIPLE = '3-persoons';

function stay(pilgrim: PilgrimForAssignment, booked: string): PilgrimStay {
  return {
    pilgrimId: pilgrim.id,
    stayAccommodationId: VOCO,
    bookedAccommodationId: booked,
    actualAccommodationId: booked,
    hasBed: pilgrim.room_type_booked !== '',
    otherHotelConfirmed: false,
  };
}

function tripleRooms(hotel: string) {
  return [1, 2, 3].map((number) =>
    makeRoom({ id: `${hotel}-${number}`, capacity: 3, room_type: TRIPLE }),
  );
}

/** One hotel's run as the service does it: filter on the booked hotel, then the matcher. */
function runHotel(hotel: string, pilgrims: PilgrimForAssignment[], stays: PilgrimStay[]) {
  const { pool } = planHotelRun({
    pilgrims,
    upgradeStay: { stayId: VOCO, stays },
    accommodationId: hotel,
  });
  const beds = pool.filter((pilgrim) => pilgrim.room_type_booked !== '');
  const babies = pool.filter((pilgrim) => pilgrim.room_type_booked === '');
  const rooms = tripleRooms(hotel);
  const allocation = allocate({ pilgrims: beds, rooms, roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });
  expectAllInvariants({ pilgrims: beds, rooms, allocation });
  attachBabiesToBookingRooms(babies, allocation, pool);
  return allocation;
}

/** pilgrim id -> room ids over both hotels. */
function runBothHotels(pilgrims: PilgrimForAssignment[], stays: PilgrimStay[]) {
  const assignments = [VOCO, ADDRESS].flatMap(
    (hotel) => runHotel(hotel, pilgrims, stays).assignments,
  );
  return pilgrims.map((pilgrim) =>
    assignments
      .filter((entry) => entry.pilgrim_id === pilgrim.id)
      .map((entry) => entry.room_availability_id),
  );
}

function family(size: number, babies = 0) {
  const members = [
    ...Array.from({ length: size }, () => ({})),
    ...Array.from({ length: babies }, () => ({ room_type_booked: '' })),
  ];
  return makeBooking('B1', members, { room_type_booked: TRIPLE });
}

describe('one booking split over two hotels (card #803)', () => {
  beforeEach(resetCounters);

  it('booking of 3 with 1 upgrade: A alone in The Address, B and C together in VOCO', () => {
    const [a, b, c] = family(3);
    const stays = [stay(a, ADDRESS), stay(b, VOCO), stay(c, VOCO)];

    expect(runBothHotels([a, b, c], stays)).toEqual([['address-1'], ['voco-1'], ['voco-1']]);
  });

  it('with a baby: the baby is in one hotel only, that of the main booker', () => {
    const [a, b, c, baby] = family(3, 1);
    const stays = [stay(a, ADDRESS), stay(b, VOCO), stay(c, VOCO), stay(baby, ADDRESS)];

    expect(runBothHotels([a, b, c, baby], stays)).toEqual([
      ['address-1'],
      ['voco-1'],
      ['voco-1'],
      ['address-1'],
    ]);
  });

  it('whole booking upgraded: together in The Address, nobody in VOCO', () => {
    const pilgrims = family(3);
    const stays = pilgrims.map((pilgrim) => stay(pilgrim, ADDRESS));

    expect(runBothHotels(pilgrims, stays)).toEqual([['address-1'], ['address-1'], ['address-1']]);
  });

  it('two upgraded adults and a baby: the baby follows to The Address', () => {
    const pilgrims = family(2, 1);
    const stays = pilgrims.map((pilgrim) => stay(pilgrim, ADDRESS));

    expect(runBothHotels(pilgrims, stays)).toEqual([['address-1'], ['address-1'], ['address-1']]);
  });

  it('a solo upgrade pilgrim of another booking does not share when "samenreizen" is on', () => {
    const [a, b, c] = family(3);
    const [x] = makeBooking('X1', [{ room_type_booked: TRIPLE }]);
    const stays = [stay(a, ADDRESS), stay(b, VOCO), stay(c, VOCO), stay(x, ADDRESS)];

    const rooms = runBothHotels([a, b, c, x], stays);

    expect(rooms[0]).toHaveLength(1);
    expect(rooms[3]).toHaveLength(1);
    expect(rooms[3]).not.toEqual(rooms[0]);
  });

  it('gives the same result when both hotels are run again', () => {
    const pilgrims = family(3, 1);
    const [a, b, c, baby] = pilgrims;
    const stays = [stay(a, ADDRESS), stay(b, VOCO), stay(c, VOCO), stay(baby, ADDRESS)];

    const first = runBothHotels(pilgrims, stays);
    const again = runBothHotels([...pilgrims].reverse(), stays);

    expect(again.reverse()).toEqual(first);
  });

  it('puts the baby in the room of a main booker who is kept in that hotel', () => {
    const [main, other, baby] = family(2, 1);
    const allocation = allocate({
      pilgrims: [other],
      rooms: tripleRooms(VOCO),
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    const kept = [{ pilgrim_id: main.id, room_availability_id: 'address-2' }];
    const here = { ...allocation, assignments: [] };

    attachBabiesBesideKept([baby], here, { kept, pilgrims: [main, other, baby] });

    expect(here.assignments).toEqual([{ pilgrim_id: baby.id, room_availability_id: 'address-2' }]);
  });
});
