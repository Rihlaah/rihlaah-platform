import { describe, expect, it } from 'vitest';

import { letterGroups, unlinkedRooms } from '@/lib/exports/room-list-linking';

import type { RoomListCard, RoomListCardOccupant } from '@/lib/exports/room-list-cards';

// Card #867: which rooms of one hotel share a letter, and which are unlinked.

function person(
  id: string,
  booking: string | null,
  overrides: Partial<RoomListCardOccupant> = {},
): RoomListCardOccupant {
  return {
    pilgrim_id: id,
    name: id.toUpperCase(),
    letter: null,
    yellow: false,
    bedless_label: null,
    booking_id: booking,
    booking_number: booking,
    booking_pilgrim_id: `bp-${id}`,
    link_group: null,
    unlinked: false,
    ...overrides,
  };
}

const guide = person('gids', null, {
  pilgrim_id: null,
  is_guide: true,
  guide_id: 'g',
  booking_pilgrim_id: null,
});

const staff = person('medewerker', null, {
  pilgrim_id: null,
  user_id: 'u',
  is_staff: true,
  booking_pilgrim_id: null,
});

function card(
  roomId: string,
  letter: string | null,
  occupants: RoomListCardOccupant[],
  unlinked = false,
): RoomListCard {
  return { room_id: roomId, letter, yellow: false, unlinked, occupants };
}

function sections(...cards: RoomListCard[]) {
  return [{ label: '2PK', places: 2, room_count: cards.length, pilgrim_count: 0, cards }];
}

describe('letterGroups', () => {
  it('lists the rooms of a letter with all pilgrims of the card, not the guide', () => {
    const groups = letterGroups(
      sections(
        card('r1', 'A', [person('a', 'b1'), person('b', 'b1'), guide, staff]),
        card('r2', 'A', [person('c', 'b2')]),
      ),
    );

    expect(groups.map((group) => group.letter)).toEqual(['A']);
    expect(groups[0].rooms.map((room) => [room.roomId, room.section, room.names])).toEqual([
      ['r1', '2PK', ['A', 'B']],
      ['r2', '2PK', ['C']],
    ]);
  });

  it('puts only the lettered names of a shared room in each letter', () => {
    const groups = letterGroups(
      sections(
        card('r1', null, [
          person('a', 'b1', { letter: 'B' }),
          person('b', 'b2', { letter: 'A' }),
          person('c', 'b3'),
        ]),
      ),
    );

    expect(groups.map((group) => [group.letter, group.rooms[0].names])).toEqual([
      ['A', ['B']],
      ['B', ['A']],
    ]);
  });

  it('orders A, Z, AA', () => {
    const groups = letterGroups(
      sections(
        card('r1', 'AA', [person('a', 'b1')]),
        card('r2', 'Z', [person('b', 'b2')]),
        card('r3', 'A', [person('c', 'b3')]),
      ),
    );

    expect(groups.map((group) => group.letter)).toEqual(['A', 'Z', 'AA']);
  });

  it('leaves out rooms without a letter', () => {
    expect(letterGroups(sections(card('r1', null, [person('a', 'b1')])))).toEqual([]);
  });

  it('has nothing to list without cards', () => {
    const noCards = [{ label: '2PK', places: 2, room_count: 1, pilgrim_count: 1 }];

    expect(letterGroups(noCards)).toEqual([]);
    expect(unlinkedRooms(noCards)).toEqual([]);
  });
});

describe('the persons a button sends', () => {
  it('are the persons with a bed, per booking', () => {
    const [group] = letterGroups(
      sections(
        card('r1', 'A', [
          person('a', 'b1'),
          person('b', 'b2'),
          person('c', 'b1'),
          person('kind', 'b1', { bedless_label: 'KZB' }),
          guide,
        ]),
      ),
    );

    expect(group.rooms[0].targets).toEqual([
      { bookingId: 'b1', bookingPilgrimIds: ['bp-a', 'bp-c'] },
      { bookingId: 'b2', bookingPilgrimIds: ['bp-b'] },
    ]);
  });

  it('are only those of the lettered booking in a shared room', () => {
    const [group] = letterGroups(
      sections(card('r1', null, [person('a', 'b1', { letter: 'A' }), person('b', 'b2')])),
    );

    expect(group.rooms[0].targets).toEqual([{ bookingId: 'b1', bookingPilgrimIds: ['bp-a'] }]);
  });

  it('are none when an older backend sends no ids', () => {
    const [group] = letterGroups(
      sections(card('r1', 'A', [person('a', null, { booking_pilgrim_id: null })])),
    );

    expect(group.rooms[0].targets).toEqual([]);
  });
});

describe('unlinkedRooms', () => {
  it('lists the flagged bookings of an unlinked room and sends their persons', () => {
    const rooms = unlinkedRooms(
      sections(
        card(
          'r1',
          null,
          [
            person('a', 'b1', { unlinked: true }),
            person('b', 'b1'),
            person('c', 'b2', { letter: 'A' }),
          ],
          true,
        ),
        card('r2', null, [person('d', 'b3')]),
      ),
    );

    expect(rooms).toEqual([
      {
        roomId: 'r1',
        section: '2PK',
        names: ['A', 'B'],
        targets: [{ bookingId: 'b1', bookingPilgrimIds: ['bp-a', 'bp-b'] }],
      },
    ]);
  });
});
