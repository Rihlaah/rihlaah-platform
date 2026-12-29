import { describe, expect, it } from 'vitest';

import {
  extraFeatures,
  formatEuroWhole,
  personAgeLabel,
  placesHint,
  roomQuantityLabel,
} from '@/lib/utils/demo-travel-checkout-display';

describe('personAgeLabel', () => {
  it('prefers the age range over the description', () => {
    expect(
      personAgeLabel({ min_age: 2, max_age: 11, description: '2 t/m 6 jaar. Tarief € 1375' }),
    ).toBe('2 t/m 11 jaar');
  });

  it('handles an open-ended range', () => {
    expect(personAgeLabel({ min_age: 12, max_age: null })).toBe('Vanaf 12 jaar');
    expect(personAgeLabel({ min_age: null, max_age: 1 })).toBe('T/m 1 jaar');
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

const NEEDED_THREE = 3;
const SELECTED_FIVE = 5;
const CHEAPEST_ROOM_PRICE = 1900;

describe('placesHint', () => {
  it('asks for persons first', () => {
    expect(placesHint(0, 0)).toBe('Selecteer eerst het aantal personen waarvoor u wilt boeken.');
  });

  it('is empty when the rooms match', () => {
    expect(placesHint(2, 2)).toBeNull();
  });

  it('names how many places are missing or too many', () => {
    expect(placesHint(NEEDED_THREE, 2)).toMatch(/^Kies nog een kamertype voor 1 persoon:/);
    expect(placesHint(2, SELECTED_FIVE)).toBe(
      'Het aantal personen in de kamers is 3 personen te veel. Pas de kamerkeuze aan.',
    );
  });
});

describe('formatting', () => {
  it('formats whole euros and room quantities', () => {
    expect(formatEuroWhole(CHEAPEST_ROOM_PRICE)).toBe('€ 1.900');
    expect(roomQuantityLabel(1)).toBe('1 persoon');
    expect(roomQuantityLabel(NEEDED_THREE)).toBe('3 personen');
  });
});
