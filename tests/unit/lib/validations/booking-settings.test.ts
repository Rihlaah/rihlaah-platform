import { describe, expect, it } from 'vitest';

import {
  DEPOSIT_RANGE_MESSAGE,
  validateDepositPercentage,
} from '@/lib/validations/booking-settings';

describe('validateDepositPercentage', () => {
  it.each([0, 30, 100])('accepts %i percent', (percentage) => {
    expect(validateDepositPercentage(percentage)).toBeNull();
  });

  it.each([null, undefined])('accepts an empty value (%s)', (percentage) => {
    expect(validateDepositPercentage(percentage)).toBeNull();
  });

  it.each([150, 101, -1])('refuses %i percent', (percentage) => {
    expect(validateDepositPercentage(percentage)).toBe(DEPOSIT_RANGE_MESSAGE);
  });

  it('refuses NaN', () => {
    expect(validateDepositPercentage(Number.NaN)).toBe(DEPOSIT_RANGE_MESSAGE);
  });

  it('uses the Dutch message', () => {
    expect(DEPOSIT_RANGE_MESSAGE).toBe('Aanbetaling moet tussen 0 en 100% liggen');
  });
});
