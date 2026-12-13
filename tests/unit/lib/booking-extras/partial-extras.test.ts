import { describe, expect, it } from 'vitest';

import {
  mergeAssignmentsForPartialToken,
  scopeExtrasToPersons,
} from '@/lib/booking-extras/partial-extras';

import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';

const MEALS: BookedExtraAssignment = {
  extra_code: 'meals',
  extra_name: 'Maaltijden',
  booked_quantity: 3,
  assigned_quantity: 2,
  assignments: [
    { booking_pilgrim_id: 'old-1', quantity: 1 },
    { booking_pilgrim_id: 'old-2', quantity: 1 },
  ],
};

describe('scopeExtrasToPersons', () => {
  it('hides the others and leaves only what is not theirs to hand out', () => {
    const [scoped] = scopeExtrasToPersons([MEALS], ['new-1']);

    expect(scoped.booked_quantity).toBe(1);
    expect(scoped.assigned_quantity).toBe(0);
    expect(scoped.assignments).toEqual([]);
  });

  it('keeps assignments of the token persons', () => {
    const [scoped] = scopeExtrasToPersons([MEALS], ['old-1', 'new-1']);

    expect(scoped.booked_quantity).toBe(2);
    expect(scoped.assignments).toEqual([{ booking_pilgrim_id: 'old-1', quantity: 1 }]);
  });

  it('drops an extra when the others already hold everything', () => {
    const allOthers = { ...MEALS, booked_quantity: 2 };

    expect(scopeExtrasToPersons([allOthers], ['new-1'])).toEqual([]);
  });
});

describe('mergeAssignmentsForPartialToken', () => {
  it('sends the untouched rows of the other persons along with the token persons', () => {
    const merged = mergeAssignmentsForPartialToken({
      payloads: [
        { extra_code: 'meals', assignments: [{ booking_pilgrim_id: 'new-1', quantity: 1 }] },
      ],
      current: [MEALS],
      bookingPilgrimIds: ['new-1'],
    });

    expect(merged).toEqual([
      {
        extra_code: 'meals',
        assignments: [
          { booking_pilgrim_id: 'old-1', quantity: 1 },
          { booking_pilgrim_id: 'old-2', quantity: 1 },
          { booking_pilgrim_id: 'new-1', quantity: 1 },
        ],
      },
    ]);
  });

  it('never keeps an old row of a token person', () => {
    const merged = mergeAssignmentsForPartialToken({
      payloads: [
        { extra_code: 'meals', assignments: [{ booking_pilgrim_id: 'old-1', quantity: 2 }] },
      ],
      current: [MEALS],
      bookingPilgrimIds: ['old-1'],
    });

    expect(merged[0].assignments).toEqual([
      { booking_pilgrim_id: 'old-2', quantity: 1 },
      { booking_pilgrim_id: 'old-1', quantity: 2 },
    ]);
  });
});
