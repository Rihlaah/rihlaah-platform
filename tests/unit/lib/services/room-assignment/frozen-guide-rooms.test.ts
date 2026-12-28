import { describe, expect, it } from 'vitest';

import { deriveFrozenRoomGenderType } from '@/lib/services/room-assignment/frozen-guide-rooms';

/**
 * Card #680: a room that holds a guide is frozen during the automatic run. Its `gender_type` is
 * derived from the guides and the bed-taking pilgrims together, never reset to null.
 */

describe('deriveFrozenRoomGenderType', () => {
  it.each([
    ['one male guide', ['male'], [], 'Male'],
    ['one female guide', ['female'], [], 'Female'],
    ['a male guide with a male pilgrim', ['male'], ['male'], 'Male'],
    ['a female guide with a female pilgrim', ['female'], ['female'], 'Female'],
    ['a male guide with a female pilgrim', ['male'], ['female'], 'Mixed'],
    ['a female guide with a male pilgrim', ['female'], ['male'], 'Mixed'],
    ['two guides of both genders', ['male', 'female'], [], 'Mixed'],
  ] as const)('is %s -> %s', (_label, guideGenders, pilgrimGenders, expected) => {
    expect(deriveFrozenRoomGenderType([...guideGenders], [...pilgrimGenders])).toBe(expected);
  });

  it('ignores a guide whose gender is other', () => {
    expect(deriveFrozenRoomGenderType(['other'], ['male'])).toBe('Male');
  });

  it('ignores a guide whose gender is not filled in', () => {
    expect(deriveFrozenRoomGenderType([null], ['female'])).toBe('Female');
  });

  it('reads the guide gender case-insensitively', () => {
    expect(deriveFrozenRoomGenderType(['Female'], [])).toBe('Female');
  });

  it('is null (leave the room unchanged) when nobody has a known gender', () => {
    expect(deriveFrozenRoomGenderType(['other', null], [])).toBeNull();
  });
});
