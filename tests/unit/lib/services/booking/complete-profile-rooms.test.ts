import { describe, expect, it } from 'vitest';

import {
  bookedPlacesByType,
  buildRoomOffer,
  personsWithoutRoom,
  personsWithUnfitRoom,
  roomFields,
  roomsForPerson,
} from '@/lib/services/booking/complete-profile-rooms';

import type { PersonRoomChoice } from '@/lib/services/booking/complete-profile-rooms';
import type { BookedRoom, RoomChoice } from '@/lib/types/booked-room';

// Card #865: the room question offers every booked room of the booking separately.

const DOUBLE = '2-persoons';
const QUAD = '4-persoons';
const QUAD_PLACES = 4;
const BOTH_DOUBLES_FULL = 4;
const ONE_DOUBLE_NOT_FULL = 3;
const GONE_NUMBER = 9;
const STALE_NUMBER = 7;

function room(displayNumber: number, type: string, number: number, places = 2): BookedRoom {
  return { display_number: displayNumber, room_type: type, room_number: number, places };
}

const TWO_DOUBLES = [room(1, DOUBLE, 1), room(2, DOUBLE, 2)];

function offerOf(
  rooms: BookedRoom[],
  quantities: [string, number][],
  outsiders: RoomChoice[] = [],
) {
  const roomSelection = quantities.map(([label, quantity]) => ({
    room_type_label: label,
    quantity,
  }));
  return buildRoomOffer({ rooms, roomSelection, outsiders });
}

function choice(personId: string, roomType = '', roomNumber: number | null = null) {
  return { personId, roomType, roomNumber };
}

function offeredTo(
  personId: string,
  offer: ReturnType<typeof offerOf>,
  choices: PersonRoomChoice[],
): number[] {
  return roomsForPerson(offer, choices, personId).map((offered) => offered.display_number);
}

describe('bookedPlacesByType', () => {
  it('sums the lines of one room type, which can have a line per price', () => {
    const lines = [
      { room_type_label: DOUBLE, quantity: 2 },
      { room_type_label: DOUBLE, quantity: 1 },
      { room_type: QUAD },
    ];

    expect(bookedPlacesByType(lines)).toEqual({ [DOUBLE]: ONE_DOUBLE_NOT_FULL, [QUAD]: 1 });
  });

  it('has no places without a room selection', () => {
    expect(bookedPlacesByType(null)).toEqual({});
  });
});

describe('roomsForPerson', () => {
  const offer = offerOf(TWO_DOUBLES, [[DOUBLE, BOTH_DOUBLES_FULL]]);

  it('offers every booked room to a person without a choice', () => {
    expect(offeredTo('a', offer, [choice('a')])).toEqual([1, 2]);
  });

  it('hides a room from a third person once two persons chose it', () => {
    const choices = [choice('a', DOUBLE, 1), choice('b', DOUBLE, 1), choice('c')];

    expect(offeredTo('c', offer, choices)).toEqual([2]);
    expect(offeredTo('a', offer, choices)).toEqual([1, 2]);
    expect(offeredTo('b', offer, choices)).toEqual([1, 2]);
  });

  it('offers two rooms when the booking does not fill them', () => {
    const threePlaces = offerOf(TWO_DOUBLES, [[DOUBLE, ONE_DOUBLE_NOT_FULL]]);
    const choices = [choice('a', DOUBLE, 1), choice('b', DOUBLE, 1), choice('c')];

    expect(offeredTo('a', threePlaces, [choice('a')])).toEqual([1, 2]);
    expect(offeredTo('c', threePlaces, choices)).toEqual([2]);
  });

  it('offers a 4-person and a 2-person room with their own display numbers', () => {
    const mixed = offerOf(
      [room(1, QUAD, 1, QUAD_PLACES), room(2, DOUBLE, 1)],
      [
        [QUAD, QUAD_PLACES],
        [DOUBLE, 2],
      ],
    );

    expect(offeredTo('a', mixed, [choice('a')])).toEqual([1, 2]);
  });

  it('keeps showing a person the room they are in, even when it is over its places', () => {
    const single = offerOf(
      [room(1, DOUBLE, 1, 1)],
      [[DOUBLE, 1]],
      [{ roomType: DOUBLE, roomNumber: 1 }],
    );

    expect(offeredTo('a', single, [choice('a', DOUBLE, 1)])).toEqual([1]);
  });

  it('partial link: hides a room that persons outside the link filled', () => {
    const outsiders = [
      { roomType: DOUBLE, roomNumber: 1 },
      { roomType: DOUBLE, roomNumber: 1 },
    ];
    const partial = offerOf(TWO_DOUBLES, [[DOUBLE, BOTH_DOUBLES_FULL]], outsiders);

    expect(offeredTo('c', partial, [choice('c')])).toEqual([2]);
  });

  it('partial link: offers a room that persons outside the link half filled', () => {
    const partial = offerOf(
      TWO_DOUBLES,
      [[DOUBLE, BOTH_DOUBLES_FULL]],
      [{ roomType: DOUBLE, roomNumber: 1 }],
    );

    expect(offeredTo('b', partial, [choice('b')])).toEqual([1, 2]);
  });

  it('partial link: an outsider with only a room type takes a place of that type', () => {
    const partial = offerOf(
      [room(1, DOUBLE, 1)],
      [[DOUBLE, 2]],
      [{ roomType: DOUBLE, roomNumber: null }],
    );
    const choices = [choice('b', DOUBLE, 1), choice('c')];

    expect(offeredTo('c', partial, [choice('c')])).toEqual([1]);
    expect(offeredTo('c', partial, choices)).toEqual([]);
  });

  it('does not count a person of the link who has no chosen room yet', () => {
    const choices = [choice('a', DOUBLE, null), choice('b', DOUBLE, null), choice('c')];

    expect(offeredTo('c', offerOf([room(1, DOUBLE, 1)], [[DOUBLE, 2]]), choices)).toEqual([1]);
  });
});

describe('personsWithUnfitRoom', () => {
  it('names the persons whose room is gone', () => {
    const offer = offerOf([room(1, DOUBLE, 1)], [[DOUBLE, 2]]);

    expect(personsWithUnfitRoom(offer, [choice('a', DOUBLE, 2), choice('b', DOUBLE, 1)])).toEqual([
      'a',
    ]);
  });

  it('keeps the first person and drops the second when outsiders took a place', () => {
    const offer = offerOf(
      TWO_DOUBLES,
      [[DOUBLE, BOTH_DOUBLES_FULL]],
      [{ roomType: DOUBLE, roomNumber: 1 }],
    );
    const choices = [choice('a', DOUBLE, 1), choice('b', DOUBLE, 1), choice('c', DOUBLE, 2)];

    expect(personsWithUnfitRoom(offer, choices)).toEqual(['b']);
  });

  it('leaves persons without a choice alone', () => {
    const offer = offerOf(TWO_DOUBLES, [[DOUBLE, BOTH_DOUBLES_FULL]]);

    expect(personsWithUnfitRoom(offer, [choice('a'), choice('b', DOUBLE, null)])).toEqual([]);
  });
});

describe('personsWithoutRoom', () => {
  it('names the persons who have not chosen a booked room', () => {
    const offer = offerOf(TWO_DOUBLES, [[DOUBLE, BOTH_DOUBLES_FULL]]);
    const choices = [
      choice('a', DOUBLE, 1),
      choice('b', DOUBLE, null),
      choice('c', DOUBLE, GONE_NUMBER),
    ];

    expect(personsWithoutRoom(offer, choices)).toEqual(['b', 'c']);
  });

  it('asks nothing without booked rooms', () => {
    expect(personsWithoutRoom(offerOf([], []), [choice('a')])).toEqual([]);
  });
});

describe('roomFields', () => {
  const offer = offerOf(TWO_DOUBLES, [[DOUBLE, BOTH_DOUBLES_FULL]]);

  it('sends the room type and number of the chosen room', () => {
    expect(roomFields(offer, choice('a', DOUBLE, 2))).toEqual({
      preferred_roomtype: DOUBLE,
      preferred_room_number: 2,
    });
  });

  it('sends nulls when nothing is chosen, so that a cleared choice is saved as cleared', () => {
    expect(roomFields(offer, choice('a'))).toEqual({
      preferred_roomtype: null,
      preferred_room_number: null,
    });
  });

  it('keeps the room type of older data and sends no number for a room that is gone', () => {
    expect(roomFields(offer, choice('a', DOUBLE, STALE_NUMBER))).toEqual({
      preferred_roomtype: DOUBLE,
      preferred_room_number: null,
    });
  });
});

describe('buildRoomOffer', () => {
  it('orders the rooms by display number', () => {
    const offer = offerOf([room(2, DOUBLE, 2), room(1, DOUBLE, 1)], [[DOUBLE, BOTH_DOUBLES_FULL]]);

    expect(offer.rooms.map((booked) => booked.display_number)).toEqual([1, 2]);
  });
});
