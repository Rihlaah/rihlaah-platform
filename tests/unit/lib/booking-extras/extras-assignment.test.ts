import { describe, expect, it } from 'vitest';

import {
  type BookedExtraAssignment,
  buildAssignmentPayloads,
  buildInitialQuantities,
  changeQuantity,
  describeAutoAssignedExtra,
  extractExtrasErrorCode,
  findIncompleteExtras,
  needsManualAssignment,
  remainingToAssign,
  splitExtras,
} from '@/lib/booking-extras/extras-assignment';

function extra(overrides: Partial<BookedExtraAssignment> = {}): BookedExtraAssignment {
  return {
    extra_code: 'diner',
    extra_name: 'Diner',
    booked_quantity: 2,
    assigned_quantity: 0,
    assignments: [],
    ...overrides,
  };
}

const FOUR = 4;

describe('needsManualAssignment', () => {
  it('asks when quantity differs from the pilgrim count (4 pilgrims, diner x2)', () => {
    expect(needsManualAssignment(extra(), FOUR)).toBe(true);
  });

  it('does not ask for a single pilgrim that already got everything', () => {
    const bagage = extra({ booked_quantity: 3, assigned_quantity: 3 });
    expect(needsManualAssignment(bagage, 1)).toBe(false);
  });

  it('does not ask when quantity equals the pilgrim count and was auto-assigned', () => {
    const diner = extra({ booked_quantity: FOUR, assigned_quantity: FOUR });
    expect(needsManualAssignment(diner, FOUR)).toBe(false);
  });

  it('asks anyway when the auto rule applies but nothing was assigned yet', () => {
    expect(
      needsManualAssignment(extra({ booked_quantity: FOUR, assigned_quantity: 0 }), FOUR),
    ).toBe(true);
  });

  it('splits manual and automatic extras', () => {
    const manual = extra({ extra_code: 'a' });
    const automatic = extra({ extra_code: 'b', booked_quantity: FOUR, assigned_quantity: FOUR });
    expect(splitExtras([manual, automatic], FOUR)).toEqual({
      manual: [manual],
      automatic: [automatic],
    });
  });
});

describe('remainingToAssign and changeQuantity', () => {
  it('counts down while amounts are increased', () => {
    let quantities = buildInitialQuantities([extra()]);
    expect(remainingToAssign(2, quantities.diner)).toBe(2);
    quantities = changeQuantity(quantities, {
      extraCode: 'diner',
      pilgrimId: 'p1',
      delta: 1,
      bookedQuantity: 2,
    });
    expect(remainingToAssign(2, quantities.diner)).toBe(1);
  });

  it('refuses to go past the booked quantity or below zero', () => {
    const full = { diner: { p1: 2 } };
    const over = changeQuantity(full, {
      extraCode: 'diner',
      pilgrimId: 'p2',
      delta: 1,
      bookedQuantity: 2,
    });
    expect(over).toBe(full);
    const under = changeQuantity(full, {
      extraCode: 'diner',
      pilgrimId: 'p2',
      delta: -1,
      bookedQuantity: 2,
    });
    expect(under).toBe(full);
  });

  it('allows several units on one pilgrim and keeps other extras untouched', () => {
    const start = { diner: { p1: 1 }, bagage: { p1: 1 } };
    const next = changeQuantity(start, {
      extraCode: 'diner',
      pilgrimId: 'p1',
      delta: 1,
      bookedQuantity: 3,
    });
    expect(next).toEqual({ diner: { p1: 2 }, bagage: { p1: 1 } });
  });

  it('prefills from existing assignments', () => {
    const prefilled = extra({ assignments: [{ booking_pilgrim_id: 'p1', quantity: 1 }] });
    expect(buildInitialQuantities([prefilled])).toEqual({ diner: { p1: 1 } });
  });
});

describe('findIncompleteExtras', () => {
  const diner = extra();
  const bagage = extra({ extra_code: 'bagage', booked_quantity: 1 });

  it('blocks until every extra matches (two extras)', () => {
    const quantities = { diner: { p1: 1, p2: 1 }, bagage: {} };
    expect(findIncompleteExtras([diner, bagage], quantities)).toEqual(['bagage']);
  });

  it('is empty when every sum equals the booked quantity', () => {
    const quantities = { diner: { p1: 1, p2: 1 }, bagage: { p3: 1 } };
    expect(findIncompleteExtras([diner, bagage], quantities)).toEqual([]);
  });
});

describe('buildAssignmentPayloads', () => {
  it('drops zero amounts and keeps babies like any other pilgrim', () => {
    const payloads = buildAssignmentPayloads([extra()], { diner: { adult: 1, baby: 1, kid: 0 } });
    expect(payloads).toEqual([
      {
        extra_code: 'diner',
        assignments: [
          { booking_pilgrim_id: 'adult', quantity: 1 },
          { booking_pilgrim_id: 'baby', quantity: 1 },
        ],
      },
    ]);
  });
});

describe('describeAutoAssignedExtra', () => {
  it('words the single-pilgrim case', () => {
    expect(
      describeAutoAssignedExtra(extra({ extra_name: 'Extra bagage', booked_quantity: 3 }), 1).text,
    ).toBe('Extra bagage (3×) is aan u toegewezen.');
  });

  it('words the one-each case', () => {
    expect(describeAutoAssignedExtra(extra({ booked_quantity: FOUR }), FOUR).text).toBe(
      'Diner (4×) is automatisch toegewezen: één per persoon.',
    );
  });
});

describe('extractExtrasErrorCode', () => {
  it.each([
    'QUANTITY_SUM_MISMATCH',
    'BOOKING_EXTRAS_UNASSIGNED',
    'COMPLETION_TOKEN_INVALID',
    'PILGRIM_NOT_IN_BOOKING',
  ])('recognises %s from the PostgREST message', (code) => {
    expect(extractExtrasErrorCode(code)).toBe(code);
  });

  it('returns null for unknown or missing messages', () => {
    expect(extractExtrasErrorCode('permission denied')).toBeNull();
    expect(extractExtrasErrorCode(undefined)).toBeNull();
  });
});
