import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  leaveHotel,
  MAKKAH,
  MEDINA,
  moveByHand,
  type PilgrimFixture,
  resetWorld,
  roommatesIn,
  roomsIn,
  sendAlert,
  TRIP_ID,
  world,
} from './trip-run-world';

import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

/** Card #866: one run for all hotels of a trip. Numbers in brackets are the card's test plan. */

vi.mock('@/lib/supabase/admin', async () => {
  const { supabaseFake } = await import('./trip-run-world');
  return { getSupabaseAdmin: () => supabaseFake };
});
vi.mock('@/lib/monitoring/alert', async () => ({
  sendAlert: (await import('./trip-run-world')).sendAlert,
}));

const { performTripRoomAssignment } =
  await import('@/lib/services/room-assignment/trip-run-service');
const { performAutomaticRoomAssignment } =
  await import('@/lib/services/room-assignment/room-assignment-service');

const run = (mode: RoomAssignmentRunMode) =>
  performTripRoomAssignment({ tripId: TRIP_ID, assignedBy: 'user-1', mode });

const AHMED: PilgrimFixture = { id: 'ahmed', booking: 'B1', chosenRoom: 1, isMainBooker: true };
const FATIMA: PilgrimFixture = { id: 'fatima', booking: 'B1', chosenRoom: 1, gender: 'female' };
const YOUSSEF: PilgrimFixture = { id: 'youssef', booking: 'B1', chosenRoom: 2 };
const KHADIJA: PilgrimFixture = { id: 'khadija', booking: 'B1', chosenRoom: 2, gender: 'female' };
const FAMILY = [AHMED, FATIMA, YOUSSEF, KHADIJA];
const COUPLES = [
  ['ahmed', 'fatima'],
  ['khadija', 'youssef'],
];

const single = (id: string, booking: string): PilgrimFixture => ({ id, booking, together: false });
const withoutChoice = ({ chosenRoom: _chosenRoom, ...pilgrim }: PilgrimFixture) => pilgrim;

beforeEach(() => {
  resetWorld(FAMILY);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('"Alles opnieuw" for the whole trip', () => {
  it('[1] fills both hotels with the same roommates', async () => {
    const outcome = await run('rebuild');

    expect(roommatesIn(MEDINA)).toEqual(COUPLES);
    expect(roommatesIn(MAKKAH)).toEqual(COUPLES);
    expect(outcome).toEqual({
      success: true,
      errors: [],
      hotels: [
        {
          accommodationId: MEDINA,
          hotelName: 'Anwar',
          status: 'assigned',
          assigned: 4,
          unplaced: [],
        },
        {
          accommodationId: MAKKAH,
          hotelName: 'VOCO',
          status: 'assigned',
          assigned: 4,
          unplaced: [],
        },
      ],
    });
  });

  it('[2] gives bookings without a choice the same roommates in both hotels', async () => {
    resetWorld([
      ...['adam', 'bilal', 'chafik', 'driss', 'emir'].map((id, i) => single(id, `S${i}`)),
      ...FAMILY.map((pilgrim) => ({ ...withoutChoice(pilgrim), booking: 'F1' })),
      { id: 'baby', booking: 'F1', roomType: null },
    ]);
    world.rooms.push({ id: 'medina-5', hotel: MEDINA }, { id: 'mekka-0', hotel: MAKKAH });

    await run('rebuild');

    expect(Object.keys(roomsIn(MEDINA)).sort()).toEqual(
      world.pilgrims.map((pilgrim) => pilgrim.id).sort(),
    );
    expect(roommatesIn(MAKKAH)).toEqual(roommatesIn(MEDINA));
  });

  it('[2] keeps those roommates when the pilgrims to place differ per hotel', async () => {
    const names = ['adam', 'bilal', 'chafik', 'driss', 'emir', 'farid'];
    resetWorld(names.map((id, i) => single(id, `S${i}`)));
    world.guideRooms = ['mekka-4'];
    moveByHand('adam', 'mekka-4');

    await run('rebuild');

    const pairs = [
      ['chafik', 'driss'],
      ['emir', 'farid'],
    ];
    expect(roommatesIn(MEDINA)).toEqual([['adam', 'bilal'], ...pairs]);
    expect(roommatesIn(MAKKAH)).toEqual([['adam'], ['bilal'], ...pairs]);
  });

  it('decides on the choice in the first hotel, not on who was together before', async () => {
    moveByHand('ahmed', 'mekka-1');
    moveByHand('khadija', 'mekka-1');

    await run('rebuild');

    expect(roommatesIn(MEDINA)).toEqual(COUPLES);
    expect(roommatesIn(MAKKAH)).toEqual(COUPLES);
  });

  it('[12] leaves a guide room and who is in it alone, and follows them in the other hotel', async () => {
    world.guideRooms = ['medina-1'];
    moveByHand('ahmed', 'medina-1');
    moveByHand('khadija', 'medina-1');

    await run('rebuild');

    expect(roomsIn(MEDINA)).toMatchObject({ ahmed: 'medina-1', khadija: 'medina-1' });
    expect(roommatesIn(MEDINA)).toContainEqual(['ahmed', 'khadija']);
    expect(roommatesIn(MAKKAH)).toContainEqual(['ahmed', 'khadija']);
  });

  it('keeps chosen roommates together when one of them is in a guide room later on', async () => {
    world.guideRooms = ['mekka-1'];
    moveByHand('ahmed', 'mekka-1');

    await run('rebuild');

    expect(roommatesIn(MEDINA)).toEqual(COUPLES);
  });

  it('[9] leaves the last pilgrims unplaced where a room is missing, and only there', async () => {
    resetWorld([...FAMILY, single('zaid', 'B2')], { medina: 3, mekka: 2 });

    const outcome = await run('rebuild');

    expect(roommatesIn(MEDINA)).toEqual([...COUPLES, ['zaid']]);
    expect(roommatesIn(MAKKAH)).toEqual(COUPLES);
    expect(outcome.hotels.map((hotel) => hotel.unplaced)).toEqual([
      [],
      [expect.objectContaining({ pilgrim_id: 'zaid', reason_code: 'CAPACITY_EXHAUSTED' })],
    ]);
    expect(world.reasons).toEqual({ [MEDINA]: [], [MAKKAH]: ['zaid'] });
  });

  it('plans every hotel before the first write', async () => {
    await run('rebuild');

    const firstWrite = world.log.findIndex((entry) => !entry.startsWith('read:'));
    const pilgrimReads = world.log.flatMap((entry, i) =>
      entry === 'read:trip_pilgrims' ? [i] : [],
    );
    expect(pilgrimReads).toHaveLength(2);
    expect(Math.max(...pilgrimReads)).toBeLessThan(firstWrite);
  });
});

describe('"Alleen pelgrims zonder kamer" for the whole trip', () => {
  it('[8] follows the roommates of the other hotel after a move by hand', async () => {
    resetWorld([AHMED, FATIMA, YOUSSEF, withoutChoice(KHADIJA)]);
    await run('rebuild');
    leaveHotel('khadija', MEDINA);
    moveByHand('fatima', 'medina-4');
    moveByHand('khadija', 'medina-4');
    leaveHotel('fatima', MAKKAH);
    leaveHotel('khadija', MAKKAH);
    const medinaBefore = roomsIn(MEDINA);

    await run('unplaced_only');

    expect(roomsIn(MEDINA)).toEqual(medinaBefore);
    expect(roommatesIn(MAKKAH)).toContainEqual(['fatima', 'khadija']);
  });

  it('[8] puts one cleared pilgrim beside the roommate who still has a room', async () => {
    resetWorld([AHMED, YOUSSEF, withoutChoice(FATIMA)]);
    moveByHand('ahmed', 'medina-1');
    moveByHand('youssef', 'medina-2');
    moveByHand('fatima', 'medina-2');
    moveByHand('ahmed', 'mekka-1');
    moveByHand('youssef', 'mekka-2');

    await run('unplaced_only');

    expect(roomsIn(MAKKAH)).toEqual({ ahmed: 'mekka-1', youssef: 'mekka-2', fatima: 'mekka-2' });
  });

  it('puts a current roommate before the chosen one', async () => {
    moveByHand('fatima', 'medina-2');
    moveByHand('khadija', 'medina-2');
    moveByHand('ahmed', 'mekka-1');
    moveByHand('khadija', 'mekka-2');

    await run('unplaced_only');

    // Fatima chose Ahmed, but shares a room with Khadija in Medina.
    expect(roomsIn(MAKKAH)).toMatchObject({ fatima: 'mekka-2', ahmed: 'mekka-1' });
  });

  it('puts an added person beside the one they chose, in every hotel', async () => {
    resetWorld([AHMED, YOUSSEF]);
    await run('rebuild');
    world.pilgrims.push(FATIMA);

    await run('unplaced_only');

    expect(roommatesIn(MEDINA)).toEqual([['ahmed', 'fatima'], ['youssef']]);
    expect(roommatesIn(MAKKAH)).toEqual([['ahmed', 'fatima'], ['youssef']]);
  });

  it('never splits current roommates for somebody who chose one of them', async () => {
    resetWorld([AHMED, YOUSSEF, FATIMA]);
    moveByHand('ahmed', 'medina-1');
    moveByHand('youssef', 'medina-1');

    await run('unplaced_only');

    expect(roommatesIn(MEDINA)).toEqual([['ahmed', 'youssef'], ['fatima']]);
    expect(roommatesIn(MAKKAH)).toEqual([['ahmed', 'youssef'], ['fatima']]);
  });

  it('keeps people apart who sleep apart in the other hotel', async () => {
    resetWorld([withoutChoice(AHMED), withoutChoice(YOUSSEF)]);
    moveByHand('ahmed', 'medina-1');
    moveByHand('youssef', 'medina-2');
    moveByHand('ahmed', 'mekka-1');

    await run('unplaced_only');

    expect(roommatesIn(MAKKAH)).toEqual([['ahmed'], ['youssef']]);
  });

  it('does not copy a room that breaks the sharing rules', async () => {
    resetWorld([
      { id: 'ahmed', booking: 'B1' },
      { id: 'omar', booking: 'B2' },
    ]);
    moveByHand('ahmed', 'medina-1');
    moveByHand('omar', 'medina-1');

    await run('unplaced_only');

    expect(roommatesIn(MAKKAH)).toEqual([['ahmed'], ['omar']]);
  });

  it('keeps everybody in the booked room type', async () => {
    resetWorld([AHMED, { ...withoutChoice(YOUSSEF), roomType: '3-persoons' }]);
    world.places['3-persoons'] = 3;
    world.rooms.push({ id: 'mekka-9', hotel: MAKKAH, type: '3-persoons' });
    moveByHand('ahmed', 'medina-1');
    moveByHand('youssef', 'medina-1');

    await run('unplaced_only');

    expect(roomsIn(MAKKAH)).toEqual({ ahmed: 'mekka-1', youssef: 'mekka-9' });
  });

  it('lets a baby follow whom it sleeps beside in the other hotel', async () => {
    resetWorld([...FAMILY, { id: 'baby', booking: 'B1', roomType: null }]);
    await run('rebuild');
    moveByHand('baby', roomsIn(MEDINA).youssef);
    leaveHotel('baby', MAKKAH);

    await run('unplaced_only');

    expect(roommatesIn(MAKKAH)).toEqual([
      ['ahmed', 'fatima'],
      ['baby', 'khadija', 'youssef'],
    ]);
  });
});

describe('a trip with an upgrade hotel', () => {
  const UPGRADE = 'address';

  beforeEach(() => {
    resetWorld([
      { ...AHMED, upgrade: UPGRADE },
      { ...FATIMA, upgrade: UPGRADE },
      { ...withoutChoice(YOUSSEF), booking: 'B2' },
      { ...withoutChoice(KHADIJA), booking: 'B2' },
    ]);
    world.hotels.push({ id: UPGRADE, name: 'Address', checkIn: '2027-05-05', upgradeOf: MAKKAH });
    world.rooms.push({ id: 'address-1', hotel: UPGRADE }, { id: 'address-2', hotel: UPGRADE });
  });

  it('[11] places there only who booked it, with the same roommates in the other city', async () => {
    await run('rebuild');

    expect(roommatesIn(UPGRADE)).toEqual([['ahmed', 'fatima']]);
    expect(roommatesIn(MAKKAH)).toEqual([['khadija', 'youssef']]);
    expect(roommatesIn(MEDINA)).toEqual(COUPLES);
  });

  it('leaves who was deliberately placed in another hotel where they are', async () => {
    moveByHand('youssef', 'address-2', true);

    await run('rebuild');

    expect(roomsIn(UPGRADE).youssef).toBe('address-2');
    expect(Object.keys(roomsIn(MAKKAH))).toEqual(['khadija']);
    expect(roommatesIn(MEDINA)).toEqual(COUPLES);
  });
});

describe('hotels that are not assigned', () => {
  it('[10] skips a hotel without kamerbeschikbaarheid and leaves it unchanged', async () => {
    world.hotels[0].hasAvailability = false;
    moveByHand('ahmed', 'mekka-1');
    world.reasons = { [MAKKAH]: ['stored'] };

    const outcome = await run('rebuild');

    expect(roommatesIn(MEDINA)).toEqual(COUPLES);
    expect(roomsIn(MAKKAH)).toEqual({ ahmed: 'mekka-1' });
    expect(world.reasons[MAKKAH]).toEqual(['stored']);
    expect(outcome.success).toBe(true);
    expect(outcome.hotels[1]).toEqual({
      accommodationId: MAKKAH,
      hotelName: 'VOCO',
      status: 'skipped_no_availability',
      assigned: 0,
      unplaced: [],
    });
  });

  it('keeps the old assignment of a hotel that fails and completes the other', async () => {
    world.refusedHotels = [MEDINA];
    world.reasons = { [MEDINA]: ['stored'] };
    moveByHand('ahmed', 'medina-3');
    moveByHand('khadija', 'medina-3');
    const before = world.assignments.map((row) => ({ ...row }));

    const outcome = await run('rebuild');

    expect(world.assignments.filter((row) => row.id.startsWith('hand'))).toEqual(before);
    expect(roommatesIn(MEDINA)).toEqual([['ahmed', 'khadija']]);
    expect(roommatesIn(MAKKAH)).toEqual(COUPLES);
    expect(world.reasons[MEDINA]).toEqual(['stored']);
    expect(outcome.success).toBe(false);
    expect(outcome.hotels.map((hotel) => hotel.status)).toEqual(['failed', 'assigned']);
    expect(sendAlert).toHaveBeenCalledTimes(1);
    expect(sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        eventKey: 'actions.run-automatic-room-assignment.hotel-failed',
        context: { accommodationId: MEDINA, restoreFailed: false },
      }),
    );
  });

  it('answers without hotels for a trip that has none', async () => {
    world.hotels = [];

    expect(await run('rebuild')).toEqual({ success: true, hotels: [], errors: [] });
  });
});

describe('[13] a trip with one hotel', () => {
  const PILGRIMS = [...FAMILY, single('adam', 'S1'), single('zaid', 'S2')];

  function oneHotel(): void {
    resetWorld([...PILGRIMS, { id: 'baby', booking: 'B1', roomType: null }], {
      medina: 3,
      mekka: 0,
    });
    world.hotels = world.hotels.filter((hotel) => hotel.id === MEDINA);
    world.guideRooms = ['medina-3'];
    moveByHand('youssef', 'medina-2');
  }

  it.each(['rebuild', 'unplaced_only'] as const)(
    'gives the same rooms and reasons as the run of that hotel (%s)',
    async (mode) => {
      oneHotel();
      const hotelOutcome = await performAutomaticRoomAssignment({
        accommodationId: MEDINA,
        tripId: TRIP_ID,
        assignedBy: 'user-1',
        mode,
      });
      const expected = { rooms: roomsIn(MEDINA), reasons: world.reasons };

      oneHotel();
      const tripOutcome = await run(mode);

      expect({ rooms: roomsIn(MEDINA), reasons: world.reasons }).toEqual(expected);
      expect(tripOutcome.hotels).toHaveLength(1);
      expect(tripOutcome.hotels[0]).toMatchObject({
        assigned: hotelOutcome.assignedPilgrims,
        unplaced: hotelOutcome.unassignedPilgrimsWithReasons,
      });
    },
  );
});
