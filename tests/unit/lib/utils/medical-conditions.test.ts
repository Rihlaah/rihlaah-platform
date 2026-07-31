import { describe, expect, it } from 'vitest';

import { parseMedicalConditionsList } from '@/lib/utils/medical-conditions';

describe('parseMedicalConditionsList', () => {
  it('parses a JSON array with a single item into a clean string', () => {
    expect(parseMedicalConditionsList('["hoge bloeddruk"]')).toEqual(['hoge bloeddruk']);
  });

  it('parses a JSON array with multiple items into separate clean strings', () => {
    const result = parseMedicalConditionsList('["Astma / COPD / Bronchitis","Diabetes Type 2"]');
    expect(result).toEqual(['Astma / COPD / Bronchitis', 'Diabetes Type 2']);
    for (const item of result) {
      expect(item).not.toMatch(/[[\]"]/);
    }
  });

  it('splits plain free text on comma separators', () => {
    expect(parseMedicalConditionsList('Diabetes, Hoge bloeddruk')).toEqual([
      'Diabetes',
      'Hoge bloeddruk',
    ]);
  });

  it('returns an empty array for null', () => {
    expect(parseMedicalConditionsList(null)).toEqual([]);
  });

  it('returns an empty array for undefined', () => {
    expect(parseMedicalConditionsList(undefined)).toEqual([]);
  });

  it('returns an empty array for an empty string', () => {
    expect(parseMedicalConditionsList('')).toEqual([]);
  });

  it('falls back to free-text handling for a malformed JSON-ish string', () => {
    expect(parseMedicalConditionsList('[Diabetes, Astma')).toEqual(['[Diabetes', 'Astma']);
  });

  it('accepts an array input directly, trimming and dropping empties', () => {
    expect(parseMedicalConditionsList(['  Diabetes ', '', 'Astma'])).toEqual(['Diabetes', 'Astma']);
  });
});
