import { describe, expect, it } from 'vitest';

import {
  applyCategoryChange,
  bookingSettingsErrorMessage,
  deviatesFromIata,
  EXTRA_CATEGORY_OPTIONS,
  extrasHaveValidCategories,
  IATA_AGE_BOUNDS,
  IATA_DEVIATION_WARNING,
  personTypesHaveValidCategories,
  validateExtraCategory,
  validatePersonTypeCategoryFields,
  withCompleteAgeBounds,
} from '@/lib/booking-settings/booking-categories';
import { DEFAULT_PERSON_TYPES, normalizePersonType } from '@/lib/types/person-type';

describe('applyCategoryChange (prefill)', () => {
  it('prefills IATA bounds when both age fields are empty', () => {
    expect(applyCategoryChange({}, 'infant')).toEqual({
      category: 'infant',
      min_age: 0,
      max_age: 1,
    });
    expect(applyCategoryChange({}, 'child')).toEqual({
      category: 'child',
      min_age: 2,
      max_age: 11,
    });
    expect(applyCategoryChange({ min_age: null, max_age: null }, 'adult')).toEqual({
      category: 'adult',
      min_age: 12,
      max_age: null,
    });
  });

  it('keeps the organiser bounds when any age field is filled', () => {
    expect(applyCategoryChange({ min_age: 2, max_age: 17 }, 'child')).toEqual({
      category: 'child',
    });
    expect(applyCategoryChange({ min_age: 12, max_age: null }, 'infant')).toEqual({
      category: 'infant',
    });
    expect(applyCategoryChange({ max_age: 5 }, 'child')).toEqual({ category: 'child' });
  });

  it('clearing the category leaves the bounds alone', () => {
    expect(applyCategoryChange({ min_age: 2, max_age: 11 }, '')).toEqual({ category: undefined });
  });
});

describe('deviatesFromIata (warning)', () => {
  it('is false for the exact IATA bounds', () => {
    expect(deviatesFromIata({ category: 'child', min_age: 2, max_age: 11 })).toBe(false);
    expect(deviatesFromIata({ category: 'adult', min_age: 12, max_age: null })).toBe(false);
    expect(deviatesFromIata({ category: 'infant', min_age: 0, max_age: 1 })).toBe(false);
  });

  it('is true for 2-17 on a child and for an adult with a maximum', () => {
    expect(deviatesFromIata({ category: 'child', min_age: 2, max_age: 17 })).toBe(true);
    expect(deviatesFromIata({ category: 'adult', min_age: 12, max_age: 80 })).toBe(true);
  });

  it('is false while there is no category or no minimum yet', () => {
    expect(deviatesFromIata({ min_age: 2, max_age: 17 })).toBe(false);
    expect(deviatesFromIata({ category: 'child' })).toBe(false);
  });

  it('uses the exact card text', () => {
    expect(IATA_DEVIATION_WARNING).toBe(
      'Luchtvaartmaatschappijen hanteren: baby 0–1, kind 2–11, volwassene vanaf 12 jaar. Exports voor luchtvaartmaatschappijen volgen altijd deze grenzen.',
    );
  });
});

describe('validatePersonTypeCategoryFields', () => {
  it('requires a category', () => {
    expect(validatePersonTypeCategoryFields({ min_age: 2, max_age: 11 })).toEqual([
      'Kies een categorie voor dit persoonstype.',
    ]);
  });

  it('requires a minimum age', () => {
    expect(validatePersonTypeCategoryFields({ category: 'child' })).toEqual([
      'Minimumleeftijd is verplicht.',
    ]);
  });

  it('rejects max below min', () => {
    expect(validatePersonTypeCategoryFields({ category: 'child', min_age: 5, max_age: 3 })).toEqual(
      ['Maximumleeftijd mag niet lager zijn dan de minimumleeftijd.'],
    );
  });

  it('rejects negative and fractional ages', () => {
    expect(validatePersonTypeCategoryFields({ category: 'child', min_age: -1 })).toHaveLength(1);
    expect(validatePersonTypeCategoryFields({ category: 'child', min_age: 2.5 })).toHaveLength(1);
  });

  it('accepts an empty maximum and max equal to min', () => {
    expect(
      validatePersonTypeCategoryFields({ category: 'adult', min_age: 12, max_age: null }),
    ).toEqual([]);
    expect(validatePersonTypeCategoryFields({ category: 'child', min_age: 5, max_age: 5 })).toEqual(
      [],
    );
  });

  it('gates a list of person types', () => {
    const valid = { category: 'adult' as const, min_age: 12, max_age: null };
    expect(personTypesHaveValidCategories([valid, valid])).toBe(true);
    expect(personTypesHaveValidCategories([valid, { min_age: 2 }])).toBe(false);
  });
});

describe('extra categories', () => {
  it('maps the 12 Dutch labels to the backend codes', () => {
    expect(EXTRA_CATEGORY_OPTIONS.map((option) => [option.label, option.value])).toEqual([
      ['Bagage', 'baggage'],
      ['Diner', 'dinner'],
      ['Excursie/Ziyarat', 'excursion'],
      ['Vervoer/Transfer', 'transport'],
      ['Kamer', 'room'],
      ['Babybed', 'baby_cot'],
      ['Paspoort', 'passport'],
      ['Visum', 'visa'],
      ['Verzekering', 'insurance'],
      ['Assistentie', 'assistance'],
      ['Hotel-upgrade', 'hotel_upgrade'],
      ['Overig', 'other'],
    ]);
  });

  it('blocks an extra without a (known) category', () => {
    expect(validateExtraCategory({})).toEqual(['Kies een categorie voor deze extra.']);
    expect(validateExtraCategory({ category: null })).toHaveLength(1);
    expect(extrasHaveValidCategories([{ category: 'dinner' }, {}])).toBe(false);
    expect(extrasHaveValidCategories([{ category: 'dinner' }, { category: 'visa' }])).toBe(true);
  });
});

describe('save payload and normalizer', () => {
  it('sends max_age null when the maximum is empty', () => {
    expect(withCompleteAgeBounds({ category: 'adult' as const, min_age: 12 })).toEqual({
      category: 'adult',
      min_age: 12,
      max_age: null,
    });
  });

  it('normalizePersonType keeps category and age bounds', () => {
    const normalized = normalizePersonType({
      name: 'Kinderen',
      category: 'child',
      min_age: 2,
      max_age: 17,
    });
    expect(normalized).toMatchObject({ category: 'child', min_age: 2, max_age: 17 });
  });

  it('DEFAULT_PERSON_TYPES mirror the IATA bounds per category', () => {
    for (const person of DEFAULT_PERSON_TYPES) {
      const bounds = IATA_AGE_BOUNDS[person.category as 'adult' | 'child' | 'infant'];
      expect(person.min_age).toBe(bounds.min_age);
      expect(person.max_age).toBe(bounds.max_age);
    }
    expect(DEFAULT_PERSON_TYPES.map((person) => person.category)).toEqual([
      'adult',
      'child',
      'infant',
    ]);
  });
});

describe('bookingSettingsErrorMessage', () => {
  it('maps backend codes to Dutch without details', () => {
    expect(bookingSettingsErrorMessage('PERSON_TYPE_CATEGORY_INVALID')).toMatch(/categorie/);
    expect(bookingSettingsErrorMessage('PERSON_TYPE_AGE_INVALID')).toMatch(/leeftijden/);
    expect(bookingSettingsErrorMessage('EXTRA_CATEGORY_INVALID')).toMatch(/extra/);
    expect(bookingSettingsErrorMessage('Validation error')).toMatch(/Controleer/);
  });

  it('returns null for unknown or empty messages', () => {
    expect(bookingSettingsErrorMessage('Something else')).toBeNull();
    expect(bookingSettingsErrorMessage(undefined)).toBeNull();
  });
});
