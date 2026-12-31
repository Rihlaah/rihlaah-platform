import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  assignRpc,
  hotelsOfRpcCalls,
  organizerSession,
  reasons,
  refusedRooms,
  resetMirrorWorld,
  session,
} from './mirror-move-world';
import {
  MAKKAH,
  MEDINA,
  moveByHand,
  resetWorld,
  roommatesIn,
  roomsIn,
  TRIP_ID,
  world,
} from './trip-run-world';

/** Card #866: a move by hand that also applies to the other hotels of the trip. */

const report = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/admin', async () => {
  const { adminFake } = await import('./mirror-move-world');
  return { getSupabaseAdmin: () => adminFake };
});
vi.mock('@/lib/observability/report-error', () => ({ reportRepositoryError: report }));

const { mirrorPilgrimMove } = await import('@/lib/services/room-assignment/mirror-move-service');

const UPGRADE = 'mekka-upgrade';

const mirror = (pilgrimId: string, accommodationId = MEDINA) =>
  mirrorPilgrimMove({
    tripId: TRIP_ID,
    accommodationId,
    pilgrimId,
    userClient: organizerSession as never,
    assignedBy: 'user-1',
  });

const makkah = (status: string, reason?: string) => ({
  hotels: [{ accommodationId: MAKKAH, hotelName: 'VOCO', status, ...(reason ? { reason } : {}) }],
});

function place(rooms: Record<string, string>): void {
  Object.entries(rooms).forEach(([pilgrimId, roomId]) => moveByHand(pilgrimId, roomId));
}

beforeEach(() => {
  report.mockClear();
  resetMirrorWorld();
  resetWorld([
    { id: 'ahmed', booking: 'B1' },
    { id: 'youssef', booking: 'B1' },
    { id: 'bilal', booking: 'B1' },
    { id: 'maryam', booking: 'B2', gender: 'female' },
  ]);
});

describe('moved to other pilgrims', () => {
  it('[3] puts the pilgrim with the same roommate in the other hotel, in one call', async () => {
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('ahmed', 'mekka-1');
    moveByHand('youssef', 'mekka-3');

    expect(await mirror('ahmed')).toEqual(makkah('moved'));

    expect(roomsIn(MAKKAH)).toEqual({ youssef: 'mekka-3', ahmed: 'mekka-3' });
    expect(assignRpc).toHaveBeenCalledExactlyOnceWith('rpc_assign_pilgrim_room', {
      p_trip_pilgrim_id: 'tp-ahmed',
      p_room_availability_id: 'mekka-3',
    });
  });

  it('gives a pilgrim without a room there one with the roommate', async () => {
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('youssef', 'mekka-3');

    expect(await mirror('ahmed')).toEqual(makkah('moved'));

    expect(roommatesIn(MAKKAH)).toEqual([['ahmed', 'youssef']]);
  });

  it('works from Mekka to Medina as well', async () => {
    place({ youssef: 'medina-2' });
    moveByHand('youssef', 'mekka-1');
    moveByHand('ahmed', 'mekka-1');

    const { hotels } = await mirror('ahmed', MAKKAH);

    expect(hotels).toEqual([{ accommodationId: MEDINA, hotelName: 'Anwar', status: 'moved' }]);
    expect(roommatesIn(MEDINA)).toEqual([['ahmed', 'youssef']]);
  });

  it('changes nothing when they already share a room there', async () => {
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('youssef', 'mekka-1');
    moveByHand('ahmed', 'mekka-1');

    expect(await mirror('ahmed')).toEqual(makkah('unchanged'));

    expect(assignRpc).not.toHaveBeenCalled();
  });

  it('[6] leaves a hotel with a full target room unchanged and says why', async () => {
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('youssef', 'mekka-1');
    moveByHand('bilal', 'mekka-1');
    moveByHand('ahmed', 'mekka-2');

    expect(await mirror('ahmed')).toEqual(makkah('not_possible', 'Deze kamer is vol.'));

    expect(roomsIn(MEDINA).ahmed).toBe('medina-1');
    expect(roomsIn(MAKKAH).ahmed).toBe('mekka-2');
  });

  it('passes the refusal of the database on', async () => {
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('youssef', 'mekka-1');
    refusedRooms.set('mekka-1', 'ROOM_GENDER_LOCKED:women');

    expect(await mirror('ahmed')).toEqual(makkah('not_possible', 'Deze kamer is voor vrouwen.'));
    expect(roomsIn(MAKKAH)).toEqual({ youssef: 'mekka-1' });
  });

  it('is not possible when the roommates are spread over two rooms there', async () => {
    world.places = { '2-persoons': 3 };
    place({ youssef: 'medina-1', bilal: 'medina-1', ahmed: 'medina-1' });
    moveByHand('youssef', 'mekka-1');
    moveByHand('bilal', 'mekka-2');

    expect(await mirror('ahmed')).toEqual(
      makkah('not_possible', 'De kamergenoten liggen hier niet samen in één kamer.'),
    );
    expect(assignRpc).not.toHaveBeenCalled();
  });

  it('is not possible when the roommates have no room there', async () => {
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('ahmed', 'mekka-1');

    expect(await mirror('ahmed')).toEqual(
      makkah('not_possible', 'De kamergenoten hebben hier geen kamer.'),
    );
    expect(roomsIn(MAKKAH)).toEqual({ ahmed: 'mekka-1' });
  });
});

describe('moved to an empty room', () => {
  it('[5] takes the first empty room of the same type in the other hotel', async () => {
    world.rooms = [
      { id: 'medina-1', hotel: MEDINA },
      { id: 'mekka-1', hotel: MAKKAH },
      { id: 'mekka-2', hotel: MAKKAH, type: '3-persoons' },
      { id: 'mekka-10', hotel: MAKKAH },
      { id: 'mekka-4', hotel: MAKKAH },
      { id: 'mekka-3', hotel: MAKKAH },
    ];
    world.guideRooms = ['mekka-3'];
    place({ ahmed: 'medina-1' });
    moveByHand('ahmed', 'mekka-1');
    moveByHand('youssef', 'mekka-1');

    expect(await mirror('ahmed')).toEqual(makkah('moved'));

    expect(roomsIn(MAKKAH)).toEqual({ ahmed: 'mekka-4', youssef: 'mekka-1' });
  });

  it('is not possible without an empty room of the type', async () => {
    world.rooms = [
      { id: 'medina-1', hotel: MEDINA },
      { id: 'mekka-1', hotel: MAKKAH },
    ];
    place({ ahmed: 'medina-1' });
    moveByHand('youssef', 'mekka-1');

    expect(await mirror('ahmed')).toEqual(
      makkah('not_possible', 'Er is hier geen lege kamer van hetzelfde type.'),
    );
  });

  it('names the lock when the only empty room is for the other gender', async () => {
    world.rooms = [
      { id: 'medina-1', hotel: MEDINA },
      { id: 'mekka-1', hotel: MAKKAH, gender: 'Female' },
      { id: 'mekka-2', hotel: MAKKAH },
    ];
    place({ ahmed: 'medina-1' });
    moveByHand('bilal', 'mekka-2');

    expect(await mirror('ahmed')).toEqual(makkah('not_possible', 'Deze kamer is voor vrouwen.'));
    expect(assignRpc).not.toHaveBeenCalled();
  });
});

describe('moved to "Niet geplaatst"', () => {
  it('[7] removes the room in the other hotel and copies the reason', async () => {
    moveByHand('ahmed', 'mekka-1');
    moveByHand('youssef', 'mekka-1');
    const reason = 'Handmatig uit kamer verwijderd door Sara Kaya';
    reasons.rows = [{ pilgrim_id: 'ahmed', accommodation_id: MEDINA, reason }];

    expect(await mirror('ahmed')).toEqual(makkah('moved'));

    expect(roomsIn(MEDINA)).toEqual({});
    expect(roomsIn(MAKKAH)).toEqual({ youssef: 'mekka-1' });
    expect(reasons.rows).toContainEqual({
      pilgrim_id: 'ahmed',
      accommodation_id: MAKKAH,
      reason,
    });
    expect(assignRpc).not.toHaveBeenCalled();
  });

  it('stores a reason of its own when the first hotel has none', async () => {
    moveByHand('ahmed', 'mekka-1');

    await mirror('ahmed');

    expect(reasons.rows).toEqual([
      expect.objectContaining({ reason: 'Handmatig uit kamer verwijderd' }),
    ]);
  });

  it('says so when the database deletes nothing', async () => {
    moveByHand('ahmed', 'mekka-1');
    session.mayDelete = false;

    expect(await mirror('ahmed')).toEqual(
      makkah('not_possible', 'Er is een fout opgetreden. Probeer het later opnieuw.'),
    );
    expect(reasons.rows).toEqual([]);
  });

  it('changes nothing for somebody without a room there', async () => {
    moveByHand('youssef', 'mekka-1');

    expect(await mirror('ahmed')).toEqual(makkah('unchanged'));
  });
});

describe('a hotel where no pilgrim has a room yet', () => {
  beforeEach(() => {
    world.guideRooms = ['mekka-1'];
  });

  it('is skipped for a move to roommates, also when a guide has a room there', async () => {
    place({ youssef: 'medina-1', ahmed: 'medina-1' });

    expect(await mirror('ahmed')).toEqual(makkah('skipped_not_assigned'));

    expect(assignRpc).not.toHaveBeenCalled();
    expect(roomsIn(MAKKAH)).toEqual({});
  });

  it('is skipped for a move to an empty room', async () => {
    place({ ahmed: 'medina-1' });

    expect(await mirror('ahmed')).toEqual(makkah('skipped_not_assigned'));

    expect(assignRpc).not.toHaveBeenCalled();
    expect(roomsIn(MAKKAH)).toEqual({});
  });

  it('follows again once somebody has a room there', async () => {
    place({ ahmed: 'medina-1' });
    moveByHand('youssef', 'mekka-2');

    expect(await mirror('ahmed')).toEqual(makkah('moved'));

    expect(roomsIn(MAKKAH)).toEqual({ youssef: 'mekka-2', ahmed: 'mekka-3' });
  });
});

describe('a stay with an upgrade hotel', () => {
  beforeEach(() => {
    world.hotels = [
      ...world.hotels,
      { id: UPGRADE, name: 'The Address', checkIn: '2027-05-05', upgradeOf: MAKKAH },
    ];
    world.rooms = [...world.rooms, { id: 'up-1', hotel: UPGRADE }, { id: 'up-2', hotel: UPGRADE }];
  });

  const upgradeHotel = (status: string) => ({
    hotels: [{ accommodationId: UPGRADE, hotelName: 'The Address', status }],
  });

  function bookUpgrade(...pilgrimIds: string[]): void {
    world.pilgrims = world.pilgrims.map((pilgrim) =>
      pilgrimIds.includes(pilgrim.id) ? { ...pilgrim, upgrade: UPGRADE } : pilgrim,
    );
  }

  it('uses the hotel the pilgrim booked in the other city', async () => {
    bookUpgrade('ahmed', 'youssef');
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('youssef', 'up-2');

    expect(await mirror('ahmed')).toEqual(upgradeHotel('moved'));

    expect(roommatesIn(UPGRADE)).toEqual([['ahmed', 'youssef']]);
    expect(roomsIn(MAKKAH)).toEqual({});
  });

  it('keeps somebody in the hotel where they were placed on purpose', async () => {
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('youssef', 'up-2', true);
    moveByHand('ahmed', 'up-1', true);

    expect(await mirror('ahmed')).toEqual(upgradeHotel('moved'));

    expect(assignRpc).toHaveBeenCalledWith(
      'rpc_assign_pilgrim_room',
      expect.objectContaining({
        p_room_availability_id: 'up-2',
        p_other_hotel_confirmed: true,
      }),
    );
  });

  it('never touches the other hotel of the stay of the move', async () => {
    place({ youssef: 'mekka-1', ahmed: 'mekka-1' });
    moveByHand('bilal', 'up-1');
    moveByHand('youssef', 'medina-1');

    const { hotels } = await mirror('ahmed', MAKKAH);

    expect(hotels.map((hotel) => hotel.accommodationId)).toEqual([MEDINA]);
    expect(hotelsOfRpcCalls()).toEqual([MEDINA]);
    expect(roomsIn(UPGRADE)).toEqual({ bilal: 'up-1' });
  });

  it('changes no other city for a move between the two hotels of a stay', async () => {
    moveByHand('ahmed', 'up-1', true);
    moveByHand('ahmed', 'medina-1');

    expect(await mirror('ahmed', MAKKAH)).toEqual({ hotels: [] });

    expect(roomsIn(MEDINA)).toEqual({ ahmed: 'medina-1' });
  });
});

describe('a trip with three cities', () => {
  beforeEach(() => {
    world.hotels = [...world.hotels, { id: 'jeddah', name: 'Corniche', checkIn: '2027-05-09' }];
    world.rooms = [...world.rooms, { id: 'jeddah-1', hotel: 'jeddah' }];
    place({ youssef: 'medina-1', ahmed: 'medina-1' });
    moveByHand('youssef', 'mekka-1');
    moveByHand('youssef', 'jeddah-1');
  });

  it('writes once per hotel, the earliest check-in first', async () => {
    const { hotels } = await mirror('ahmed');

    expect(hotels.map((hotel) => hotel.status)).toEqual(['moved', 'moved']);
    expect(hotelsOfRpcCalls()).toEqual([MAKKAH, 'jeddah']);
  });

  it('goes on after a hotel that fails', async () => {
    assignRpc.mockRejectedValueOnce(new Error('connection lost'));

    const { hotels } = await mirror('ahmed');

    expect(hotels).toEqual([
      expect.objectContaining({
        hotelName: 'VOCO',
        status: 'not_possible',
        reason: 'Er is een fout opgetreden. Probeer het later opnieuw.',
      }),
      expect.objectContaining({ hotelName: 'Corniche', status: 'moved' }),
    ]);
    expect(report).toHaveBeenCalledWith('mirror-move.hotel', expect.any(Error));
  });
});

it('refuses a pilgrim who is not on the trip', async () => {
  expect(await mirror('stranger')).toEqual({ hotels: [], error: 'Geen toegang.' });
  expect(assignRpc).not.toHaveBeenCalled();
});
