/* eslint-disable no-magic-numbers -- table-driven expectations */
import { describe, expect, it } from 'vitest';

import {
  formatPaymentDeadline,
  MAX_DEADLINE_AMOUNT,
  validateCustomDeadlineAmount,
} from '@/lib/email/payment-deadline';

describe('formatPaymentDeadline', () => {
  it.each([
    [1, 'dagen', '1 dag'],
    [2, 'dagen', '2 dagen'],
    [1, 'uur', '1 uur'],
    [5, 'uur', '5 uur'],
    [1, 'weken', '1 week'],
    [3, 'weken', '3 weken'],
  ] as const)('formats %s %s as "%s"', (amount, unit, expected) => {
    expect(formatPaymentDeadline(amount, unit)).toBe(expected);
  });

  it('gives the preset "1 week" and Anders + 1 Weken the same text', () => {
    expect(formatPaymentDeadline(1, 'weken')).toBe('1 week');
  });

  it('does not convert weeks to days', () => {
    expect(formatPaymentDeadline(2, 'weken')).not.toContain('dag');
  });
});

describe('validateCustomDeadlineAmount', () => {
  it.each(['0', '-1', '1.5', 'abc', ''])('rejects "%s"', (raw) => {
    expect(validateCustomDeadlineAmount(raw, 'weken')).toMatch(/minimaal 1/);
  });

  it('accepts the minimum and the maximum of each unit', () => {
    for (const unit of ['dagen', 'uur', 'weken'] as const) {
      expect(validateCustomDeadlineAmount('1', unit)).toBeNull();
      expect(validateCustomDeadlineAmount(String(MAX_DEADLINE_AMOUNT[unit]), unit)).toBeNull();
    }
  });

  it('rejects a value above the maximum with a clear message', () => {
    expect(validateCustomDeadlineAmount('13', 'weken')).toBe('Kies maximaal 12 weken.');
  });
});
