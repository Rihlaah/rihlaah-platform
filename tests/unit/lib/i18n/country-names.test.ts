import { describe, expect, it } from 'vitest';

import { COUNTRIES } from '@/lib/constants/countries';
import { COUNTRY_CODES } from '@/lib/constants/country-codes';
import { COUNTRY_ISO_CODES } from '@/lib/constants/country-iso-codes';
import { countryLabel, countryNameByCode } from '@/lib/i18n/country-names';

// Card #703: the stored value is the Dutch name; only the label follows the language.

describe('country names', () => {
  it('has a code for every stored country and no code twice', () => {
    for (const country of COUNTRIES) {
      expect(COUNTRY_ISO_CODES[country], country).toMatch(/^[A-Z]{2}$/);
    }
    const codes = Object.values(COUNTRY_ISO_CODES);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('shows the stored Dutch name exactly in Dutch', () => {
    for (const country of COUNTRIES) {
      expect(countryLabel(country, 'nl')).toBe(country);
    }
  });

  it('names every country in English and Arabic', () => {
    for (const country of COUNTRIES) {
      expect(countryLabel(country, 'en'), country).not.toBe('');
      expect(countryLabel(country, 'ar'), country).toMatch(/[؀-ۿ]/);
    }
    expect(countryLabel('Marokko', 'en')).toBe('Morocco');
    expect(countryLabel('Marokko', 'ar')).toBe('المغرب');
  });

  it('keeps a name without a code in every language', () => {
    expect(countryLabel('Nergens', 'en')).toBe('Nergens');
    expect(countryLabel('Nergens', 'ar')).toBe('Nergens');
  });

  it('names the dial-code countries from their own ISO code', () => {
    for (const entry of COUNTRY_CODES) {
      expect(countryNameByCode(entry.code, entry.name, 'nl')).toBe(entry.name);
      expect(countryNameByCode(entry.code, entry.name, 'en')).not.toBe(entry.code);
    }
  });
});
