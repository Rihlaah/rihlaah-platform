import { describe, expect, it } from 'vitest';

import {
  describeSituation,
  type MirrorRoom,
  planMirrorMove,
} from '@/lib/services/room-assignment/mirror-move-plan';

/** Card #866: which room in another hotel belongs to a move by hand. */

const AHMED = { id: 'ahmed', gender: 'male', needsBed: true } as const;

const room = (id: string, pilgrimIds: string[] = [], over: Partial<MirrorRoom> = {}) => ({
  id,
  roomNumber: id,
  roomType: '2-persoons',
  genderType: null,
  pilgrimIds,
  hasGuide: false,
  ...over,
});

/** Somebody else has a room: the hotel is assigned. */
const TAKEN = room('99', ['bilal']);

const ALONE = { kind: 'alone', roomType: '2-persoons' } as const;
const withRoommates = (...roommateIds: string[]) =>
  ({ kind: 'with_roommates', roommateIds }) as const;

describe('describeSituation', () => {
  it('names the other pilgrims in the room', () => {
    const rooms = [room('1', ['ahmed', 'youssef']), room('2', ['bilal'])];

    expect(describeSituation('ahmed', rooms)).toEqual(withRoommates('youssef'));
  });

  it('keeps the room type of somebody who is alone', () => {
    expect(describeSituation('ahmed', [room('1', ['ahmed'])])).toEqual(ALONE);
  });

  it('is unplaced without a room', () => {
    expect(describeSituation('ahmed', [room('1')])).toEqual({ kind: 'unplaced' });
  });
});

describe('planMirrorMove with roommates', () => {
  it('goes to the room of the roommates', () => {
    const rooms = [room('1', ['ahmed']), room('2', ['youssef'])];

    expect(planMirrorMove(withRoommates('youssef'), AHMED, rooms)).toEqual({
      kind: 'move',
      roomId: '2',
    });
  });

  it('follows the roommates that have a room when the others have none', () => {
    const rooms = [room('2', ['youssef'])];

    expect(planMirrorMove(withRoommates('youssef', 'bilal'), AHMED, rooms)).toEqual({
      kind: 'move',
      roomId: '2',
    });
  });

  it('changes nothing when they already share the room', () => {
    const rooms = [room('1', ['youssef', 'ahmed'])];

    expect(planMirrorMove(withRoommates('youssef'), AHMED, rooms)).toEqual({ kind: 'unchanged' });
  });

  it('is not possible when the roommates are spread over two rooms', () => {
    const rooms = [room('1', ['youssef']), room('2', ['bilal'])];

    expect(planMirrorMove(withRoommates('youssef', 'bilal'), AHMED, rooms)).toEqual({
      kind: 'not_possible',
      reason: 'De kamergenoten liggen hier niet samen in één kamer.',
    });
  });

  it('is not possible when no roommate has a room', () => {
    expect(planMirrorMove(withRoommates('youssef'), AHMED, [room('1'), TAKEN])).toEqual({
      kind: 'not_possible',
      reason: 'De kamergenoten hebben hier geen kamer.',
    });
  });
});

describe('planMirrorMove for somebody alone', () => {
  it('takes the empty room of the same type with the lowest number', () => {
    const rooms = [
      room('10'),
      room('9'),
      room('1', ['bilal']),
      room('2', [], { roomType: '3-persoons' }),
      room('3', [], { hasGuide: true }),
    ];

    expect(planMirrorMove(ALONE, AHMED, rooms)).toEqual({ kind: 'move', roomId: '9' });
  });

  it('changes nothing for somebody who is already alone', () => {
    const rooms = [room('1'), room('2', ['ahmed'], { roomType: '3-persoons' })];

    expect(planMirrorMove(ALONE, AHMED, rooms)).toEqual({ kind: 'unchanged' });
  });

  it('skips an empty room that is locked for women', () => {
    const rooms = [room('1', [], { genderType: 'Female' }), room('2'), TAKEN];

    expect(planMirrorMove(ALONE, AHMED, rooms)).toEqual({ kind: 'move', roomId: '2' });
    expect(planMirrorMove(ALONE, { ...AHMED, needsBed: false }, rooms)).toEqual({
      kind: 'move',
      roomId: '1',
    });
  });

  it('tries a locked room when there is no other, so its refusal is the reason', () => {
    const rooms = [room('1', [], { genderType: 'Female' }), TAKEN];

    expect(planMirrorMove(ALONE, AHMED, rooms)).toEqual({ kind: 'move', roomId: '1' });
  });

  it('is not possible without an empty room of the type', () => {
    const rooms = [room('1', ['ahmed', 'bilal']), room('2', [], { roomType: '3-persoons' })];

    expect(planMirrorMove(ALONE, AHMED, rooms)).toEqual({
      kind: 'not_possible',
      reason: 'Er is hier geen lege kamer van hetzelfde type.',
    });
  });
});

describe('planMirrorMove for somebody without a room', () => {
  it('takes the pilgrim out of the room', () => {
    const rooms = [room('1', ['ahmed', 'bilal']), room('2')];

    expect(planMirrorMove({ kind: 'unplaced' }, AHMED, rooms)).toEqual({
      kind: 'take_out',
      roomIds: ['1'],
    });
  });

  it('changes nothing without a room', () => {
    expect(planMirrorMove({ kind: 'unplaced' }, AHMED, [room('1'), TAKEN])).toEqual({
      kind: 'unchanged',
    });
  });
});

describe('planMirrorMove for a hotel where no pilgrim has a room yet', () => {
  it.each([
    ['with roommates', withRoommates('youssef')],
    ['alone', ALONE],
    ['without a room', { kind: 'unplaced' } as const],
  ])('leaves the hotel alone for somebody %s', (_situation, situation) => {
    const rooms = [room('1'), room('2', [], { hasGuide: true })];

    expect(planMirrorMove(situation, AHMED, rooms)).toEqual({ kind: 'skipped_not_assigned' });
    expect(planMirrorMove(situation, AHMED, [])).toEqual({ kind: 'skipped_not_assigned' });
  });
});
