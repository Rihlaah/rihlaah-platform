/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  discountFromSnapshot,
  parseDiscountSnapshot,
} from '@/lib/services/booking/amendment/discount-snapshot';

describe('discountFromSnapshot (port of fn_discount_from_snapshot)', () => {
  it('takes a percentage of gross', () => {
    const snapshot = {
      code: 'KORTING10',
      discount_type: 'percentage',
      discount_scope: 'total',
      value: 10,
    };
    expect(discountFromSnapshot(snapshot, 2000, 1)).toBe(200);
    expect(discountFromSnapshot(snapshot, 1234.55, 1)).toBe(123.46);
  });

  it('multiplies per_pax by pax (at least 1)', () => {
    const snapshot = { code: 'PP50', discount_type: 'fixed', discount_scope: 'per_pax', value: 50 };
    expect(discountFromSnapshot(snapshot, 5000, 3)).toBe(150);
    expect(discountFromSnapshot(snapshot, 5000, 0)).toBe(50);
  });

  it('gives the fixed value for total scope', () => {
    const snapshot = {
      code: 'VAST100',
      discount_type: 'fixed',
      discount_scope: 'total',
      value: 100,
    };
    expect(discountFromSnapshot(snapshot, 2000, 4)).toBe(100);
  });

  it('caps the discount at gross', () => {
    const snapshot = { code: 'PP50', discount_type: 'fixed', discount_scope: 'per_pax', value: 50 };
    expect(discountFromSnapshot(snapshot, 120, 3)).toBe(120);
  });

  it('gives 0 for a NULL snapshot or a non-positive gross', () => {
    expect(discountFromSnapshot(null, 2000, 2)).toBe(0);
    const snapshot = {
      code: 'VAST100',
      discount_type: 'fixed',
      discount_scope: 'total',
      value: 100,
    };
    expect(discountFromSnapshot(snapshot, -10, 1)).toBe(0);
  });

  it('parses a stored snapshot and rejects junk', () => {
    expect(
      parseDiscountSnapshot({
        code: 'PP50',
        discount_type: 'fixed',
        discount_scope: 'per_pax',
        value: '50',
      }),
    ).toEqual({ code: 'PP50', discount_type: 'fixed', discount_scope: 'per_pax', value: 50 });
    expect(parseDiscountSnapshot(null)).toBeNull();
    expect(parseDiscountSnapshot({ value: 'x' })).toBeNull();
  });
});
