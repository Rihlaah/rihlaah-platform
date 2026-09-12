import { describe, expect, it } from 'vitest';

import {
  personTypeByName,
  priceRuleFor,
  roomPlacesFor,
} from '@/lib/services/booking/pricing/person-type-lookup';
import { normalizePersonType, type PersonTypeConfig } from '@/lib/types/person-type';

const personTypes: PersonTypeConfig[] = [
  normalizePersonType({ name: 'Volwassenen', price_rule: { kind: 'none' }, room_places: 1 }),
  normalizePersonType({
    name: 'Kinderen zonder bed',
    price_rule: { kind: 'fixed', amount: 1375 },
    room_places: 0,
  }),
];

describe('personTypeByName', () => {
  it('matches exactly after trim + lowercase', () => {
    expect(personTypeByName(personTypes, '  volwassenen  ')?.name).toBe('Volwassenen');
    expect(personTypeByName(personTypes, 'VOLWASSENEN')?.name).toBe('Volwassenen');
  });

  it('returns undefined for an unknown name', () => {
    expect(personTypeByName(personTypes, 'Onbekend')).toBeUndefined();
  });
});

describe('roomPlacesFor', () => {
  it('returns the configured room_places for a known name', () => {
    expect(roomPlacesFor(personTypes, 'Kinderen zonder bed')).toBe(0);
    expect(roomPlacesFor(personTypes, 'Volwassenen')).toBe(1);
  });

  it('defaults to 1 for an unknown traveler name', () => {
    expect(roomPlacesFor(personTypes, 'Onbekend')).toBe(1);
  });
});

describe('priceRuleFor', () => {
  it('returns the configured price rule for a known name', () => {
    expect(priceRuleFor(personTypes, 'Kinderen zonder bed')).toEqual({
      kind: 'fixed',
      amount: 1375,
    });
  });

  it('defaults to none for an unknown traveler name', () => {
    expect(priceRuleFor(personTypes, 'Onbekend')).toEqual({ kind: 'none' });
  });
});
