import { describe, expect, it } from 'vitest';

import {
  formatPhoneForDisplay,
  INVALID_PHONE_MESSAGE,
  parsePhoneNumber,
  toE164OrOriginal,
  validatePhoneNumber,
} from '@/lib/utils/phone';

describe('parsePhoneNumber', () => {
  it.each([
    ['06 12345678', 'NL', '+31612345678'],
    ['0612345678', 'NL', '+31612345678'],
    ['+31 6 12345678', 'NL', '+31612345678'],
    ['+31 (0)6 12345678', 'NL', '+31612345678'],
    ['0031612345678', 'NL', '+31612345678'],
    ['31612345678', 'NL', '+31612345678'],
    ['612345678', 'NL', '+31612345678'],
    ['0470 12 34 56', 'BE', '+32470123456'],
    ['+212 612345678', 'NL', '+212612345678'],
  ])('parses %s (%s) to %s', (input, country, expected) => {
    expect(parsePhoneNumber(input, country)).toEqual({ isValid: true, e164: expected });
  });

  it.each(['abc', '', '123', '+31 12', '06-1234', '+31abc612345678', '0612345678901234'])(
    'refuses %s',
    (input) => {
      expect(parsePhoneNumber(input, 'NL').isValid).toBe(false);
    },
  );
});

describe('validatePhoneNumber', () => {
  it('answers the Dutch message for garbage and null for a valid number', () => {
    expect(validatePhoneNumber('abc')).toBe(INVALID_PHONE_MESSAGE);
    expect(validatePhoneNumber('+31612345678')).toBeNull();
  });
});

describe('toE164OrOriginal', () => {
  it('stores E.164 and keeps unparseable input as typed', () => {
    expect(toE164OrOriginal('06 12345678', 'NL')).toBe('+31612345678');
    expect(toE164OrOriginal(' abc ', 'NL')).toBe('abc');
  });
});

describe('formatPhoneForDisplay', () => {
  it('shows the country code once for a stored E.164 number', () => {
    expect(formatPhoneForDisplay('+31612345678', 'NL')).toBe('+31 6 12345678');
  });

  it('does not double the country code for a stored national number', () => {
    expect(formatPhoneForDisplay('0612345678', 'NL')).toBe('+31 6 12345678');
    expect(formatPhoneForDisplay('31612345678', 'NL')).toBe('+31 6 12345678');
  });

  it('shows a dash when empty and the raw text when it cannot be parsed', () => {
    expect(formatPhoneForDisplay('', 'NL')).toBe('-');
    expect(formatPhoneForDisplay(null)).toBe('-');
    expect(formatPhoneForDisplay('abc', 'NL')).toBe('abc');
  });

  it('formats other countries with their dial code', () => {
    expect(formatPhoneForDisplay('+32470123456')).toBe('+32 470123456');
  });
});
