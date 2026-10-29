import { describe, expect, it } from 'vitest';

import {
  BELGIAN_POSTAL_CODE_MESSAGE,
  DUTCH_POSTAL_CODE_MESSAGE,
  normalizePostalCode,
  validatePostalCodeForCountry,
} from '@/lib/utils/postal-code';

describe('normalizePostalCode', () => {
  it('formats Dutch postcodes as "1234 AB"', () => {
    expect(normalizePostalCode('1234ab')).toBe('1234 AB');
    expect(normalizePostalCode(' 1234  ab ')).toBe('1234 AB');
  });

  it('only trims anything else', () => {
    expect(normalizePostalCode(' 9000 ')).toBe('9000');
    expect(normalizePostalCode('SW1A 1AA')).toBe('SW1A 1AA');
  });
});

describe('validatePostalCodeForCountry', () => {
  it('accepts and refuses Dutch postcodes', () => {
    expect(validatePostalCodeForCountry('1234ab', 'Nederland')).toBeNull();
    expect(validatePostalCodeForCountry('12345', 'NL')).toBe(DUTCH_POSTAL_CODE_MESSAGE);
  });

  it('accepts and refuses Belgian postcodes', () => {
    expect(validatePostalCodeForCountry('9000', 'België')).toBeNull();
    expect(validatePostalCodeForCountry('90000', 'BE')).toBe(BELGIAN_POSTAL_CODE_MESSAGE);
  });

  it('does not judge other countries', () => {
    expect(validatePostalCodeForCountry('SW1A 1AA', 'Verenigd Koninkrijk')).toBeNull();
  });
});
