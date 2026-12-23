import { describe, expect, it } from 'vitest';

import {
  canAssignMore,
  changeQuantity,
  withRecordedMaximum,
} from '@/lib/booking-extras/extras-assignment';

import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';

const MANY = 5;

const extra: BookedExtraAssignment = {
  extra_code: 'dinner',
  extra_name: 'Diner',
  booked_quantity: 2,
  assigned_quantity: 0,
  assignments: [],
};

describe('maximum per person when assigning extras (card #795)', () => {
  it('reads the maximum recorded on the booking', () => {
    const [recorded] = withRecordedMaximum([extra], [{ extra_code: 'dinner', max_per_person: 1 }]);
    expect(recorded.max_per_person).toBe(1);
  });

  it('leaves a booking without a recorded maximum unchanged', () => {
    expect(withRecordedMaximum([extra], [{ extra_code: 'dinner' }])).toEqual([extra]);
    expect(withRecordedMaximum([extra], null)).toEqual([extra]);
  });

  it('gives a person at most 1 when the maximum is 1', () => {
    const change = { extraCode: 'dinner', pilgrimId: 'p1', delta: 1 as const, bookedQuantity: 2 };
    const full = { dinner: { p1: 1 } };
    expect(changeQuantity(full, { ...change, maxPerPerson: 1 })).toBe(full);
    expect(changeQuantity(full, { ...change, maxPerPerson: null }).dinner.p1).toBe(2);
    expect(canAssignMore({ max_per_person: 1 }, 1)).toBe(false);
    expect(canAssignMore({}, MANY)).toBe(true);
  });

  it('still allows 2 pilgrims with 4 suitcases, divided 3 + 1', () => {
    let quantities = {};
    for (const pilgrimId of ['p1', 'p1', 'p1', 'p2']) {
      quantities = changeQuantity(quantities, {
        extraCode: 'case',
        pilgrimId,
        delta: 1,
        bookedQuantity: 4,
        maxPerPerson: null,
      });
    }
    expect(quantities).toEqual({ case: { p1: 3, p2: 1 } });
  });
});
