import { describe, expect, it } from 'vitest';

import {
  DEPOSIT_RANGE_MESSAGE,
  validateDepositPercentage,
} from '@/lib/validations/booking-settings';

const TYPICAL_DEPOSIT = 30;
const WAY_ABOVE_RANGE = 150;
const JUST_ABOVE_RANGE = 101;
const VALID_PERCENTAGES = [0, TYPICAL_DEPOSIT, 100];
const INVALID_PERCENTAGES = [WAY_ABOVE_RANGE, JUST_ABOVE_RANGE, -1];

describe('validateDepositPercentage', () => {
  it.each(VALID_PERCENTAGES)('accepts %i percent', (percentage) => {
    expect(validateDepositPercentage(percentage)).toBeNull();
  });

  it.each([null, undefined])('accepts an empty value (%s)', (percentage) => {
    expect(validateDepositPercentage(percentage)).toBeNull();
  });

  it.each(INVALID_PERCENTAGES)('refuses %i percent', (percentage) => {
    expect(validateDepositPercentage(percentage)).toBe(DEPOSIT_RANGE_MESSAGE);
  });

  it('refuses NaN', () => {
    expect(validateDepositPercentage(Number.NaN)).toBe(DEPOSIT_RANGE_MESSAGE);
  });

  it('uses the Dutch message', () => {
    expect(DEPOSIT_RANGE_MESSAGE).toBe('Aanbetaling moet tussen 0 en 100% liggen');
  });
});
