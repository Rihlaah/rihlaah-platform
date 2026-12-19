import { describe, expect, it } from 'vitest';

import {
  extraFeatures,
  formatEuroWhole,
  personAgeLabel,
  placesHint,
  roomQuantityLabel,
} from '@/components/booking/templates-demo-travels/demoTravelsDisplay';

describe('personAgeLabel', () => {
  it('prefers the age range over the description', () => {
    expect(
      personAgeLabel({ min_age: 2, max_age: 11, description: '2 t/m 6 jaar. Tarief € 1375' }),
    ).toBe('2 t/m 11 jaar');
  });

  it('handles an open-ended range', () => {
    expect(personAgeLabel({ min_age: 12, max_age: null, description: null })).toBe('Vanaf 12 jaar');
    expect(personAgeLabel({ min_age: null, max_age: 1, description: null })).toBe('T/m 1 jaar');
  });

  it('falls back to the description, or nothing', () => {
    expect(personAgeLabel({ description: 'Vanaf 12 jaar' })).toBe('Vanaf 12 jaar');
    expect(personAgeLabel({})).toBe('');
  });
});

describe('extraFeatures', () => {
  it('lists the description only, not the text fields', () => {
    expect(extraFeatures({ text_field_1: 'Dagelijks', description: 'Buffet' })).toEqual(['Buffet']);
    expect(extraFeatures({ text_field_1: 'Dagelijks' })).toEqual([]);
  });
});

describe('placesHint', () => {
  it('asks for persons first', () => {
    expect(placesHint(0, 0)).toBe('Selecteer eerst het aantal personen waarvoor u wilt boeken.');
  });

  it('is empty when the rooms match', () => {
    expect(placesHint(2, 2)).toBeNull();
  });

  it('names how many places are missing or too many', () => {
    expect(placesHint(3, 2)).toMatch(/^Kies nog een kamertype voor 1 persoon:/);
    expect(placesHint(2, 5)).toBe(
      'Het aantal personen in de kamers is 3 personen te veel. Pas de kamerkeuze aan.',
    );
  });
});

describe('formatting', () => {
  it('formats whole euros and room quantities', () => {
    expect(formatEuroWhole(1900)).toBe('€ 1.900');
    expect(roomQuantityLabel(1)).toBe('1 persoon');
    expect(roomQuantityLabel(3)).toBe('3 personen');
  });
});
