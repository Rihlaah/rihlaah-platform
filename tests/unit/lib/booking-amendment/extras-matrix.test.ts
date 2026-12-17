import { describe, expect, it } from 'vitest';

import {
  MAX_EXTRA_QUANTITY,
  pilgrimInitials,
  stepExtraQuantity,
  sumQuantities,
} from '@/lib/booking-amendment/extras-matrix';

// Card #650 round 3: the pure rules behind the "Extra's" matrix of the amendment wizard.

describe('stepExtraQuantity', () => {
  it('adds and subtracts one', () => {
    expect(stepExtraQuantity(2, 1)).toBe(3);
    expect(stepExtraQuantity(2, -1)).toBe(1);
  });

  it('never goes below zero', () => {
    expect(stepExtraQuantity(0, -1)).toBe(0);
  });

  it('never goes above the limit the number input used to enforce', () => {
    expect(MAX_EXTRA_QUANTITY).toBe(50);
    expect(stepExtraQuantity(MAX_EXTRA_QUANTITY, 1)).toBe(MAX_EXTRA_QUANTITY);
  });
});

describe('pilgrimInitials', () => {
  it('takes the first letter of the first and the last word', () => {
    expect(pilgrimInitials('Nadia El Idrissi')).toBe('NI');
    expect(pilgrimInitials('Yassin Bakkali')).toBe('YB');
  });

  it('uppercases and copes with one word and extra spaces', () => {
    expect(pilgrimInitials('  omar ')).toBe('O');
    expect(pilgrimInitials('fatima   amrani')).toBe('FA');
  });

  it('keeps Arabic letters', () => {
    expect(pilgrimInitials('ليلى حداد')).toBe('لح');
  });

  it('is empty for an empty name', () => {
    expect(pilgrimInitials('')).toBe('');
  });
});

describe('sumQuantities', () => {
  it('adds the quantities', () => {
    expect(sumQuantities([1, 0, 4])).toBe(5);
    expect(sumQuantities([])).toBe(0);
  });
});
