import { describe, expect, it } from 'vitest';

import {
  MAX_EXTRA_QUANTITY,
  pilgrimInitials,
  stepExtraQuantity,
  sumQuantities,
} from '@/lib/booking-amendment/extras-matrix';

// Card #650 round 3: the pure rules behind the "Extra's" matrix of the amendment wizard.

const SOME_QUANTITY = 2;
const LIMIT_OF_THE_OLD_NUMBER_INPUT = 50;

describe('stepExtraQuantity', () => {
  it('adds and subtracts one', () => {
    expect(stepExtraQuantity(SOME_QUANTITY, 1)).toBe(SOME_QUANTITY + 1);
    expect(stepExtraQuantity(SOME_QUANTITY, -1)).toBe(SOME_QUANTITY - 1);
  });

  it('never goes below zero', () => {
    expect(stepExtraQuantity(0, -1)).toBe(0);
  });

  it('never goes above the limit the number input used to enforce', () => {
    expect(MAX_EXTRA_QUANTITY).toBe(LIMIT_OF_THE_OLD_NUMBER_INPUT);
    expect(stepExtraQuantity(MAX_EXTRA_QUANTITY, 1)).toBe(MAX_EXTRA_QUANTITY);
  });
});

const NON_JOINER = '\u200c';

describe('pilgrimInitials', () => {
  it('takes the first letter of the first and of the last word', () => {
    expect(pilgrimInitials('Nadia El Idrissi')).toBe(`N${NON_JOINER}I`);
    expect(pilgrimInitials('Yassin Bakkali')).toBe(`Y${NON_JOINER}B`);
  });

  it('uppercases and copes with one word and extra spaces', () => {
    expect(pilgrimInitials('  omar ')).toBe('O');
    expect(pilgrimInitials('fatima   amrani')).toBe(`F${NON_JOINER}A`);
  });

  it('keeps Arabic letters apart so they do not join into a word', () => {
    const initials = pilgrimInitials('ياسين بكالي');
    expect(initials).toBe(`ي${NON_JOINER}ب`);
    expect(initials).toContain(NON_JOINER);
    expect(initials.replace(NON_JOINER, '')).toBe('يب');
  });

  it('is empty for an empty name', () => {
    expect(pilgrimInitials('')).toBe('');
  });
});

describe('sumQuantities', () => {
  it('adds the quantities', () => {
    expect(sumQuantities([SOME_QUANTITY, 0, SOME_QUANTITY])).toBe(SOME_QUANTITY * 2);
    expect(sumQuantities([])).toBe(0);
  });
});
