import { describe, expect, it } from 'vitest';

import { countBookedPlaces, countRoomPersons } from '@/lib/services/booking/pricing/person-counts';
import {
  DEFAULT_PERSON_TYPES,
  normalizePersonType,
  type PersonTypeConfig,
} from '@/lib/types/person-type';

// §8 example config: docs/tickets/CARD_240_PERSON_TYPE_PRICING_PLAN.md
const exampleConfig: PersonTypeConfig[] = [
  normalizePersonType({ name: 'Volwassen', price_rule: { kind: 'none' }, room_places: 1 }),
  normalizePersonType({
    name: 'Kinderen zonder bed',
    price_rule: { kind: 'fixed', amount: 1375 },
    room_places: 0,
  }),
  normalizePersonType({
    name: 'Kind met bed',
    price_rule: { kind: 'discount', amount: 125 },
    room_places: 1,
  }),
  normalizePersonType({ name: 'Baby', price_rule: { kind: 'fixed', amount: 350 }, room_places: 0 }),
];

const exampleTravelers = {
  Volwassen: 2,
  'Kind met bed': 1,
  'Kinderen zonder bed': 1,
  Baby: 1,
};

const EXPECTED_ROOM_OCCUPANT_COUNT = 3;

describe('countRoomPersons (§8 example)', () => {
  it('counts only travelers whose person type occupies a room place', () => {
    // 2 Volwassen + 1 Kind met bed = 3; the two fixed 0-place types don't count
    expect(countRoomPersons(exampleTravelers, exampleConfig)).toBe(EXPECTED_ROOM_OCCUPANT_COUNT);
  });
});

describe('countBookedPlaces (§8 example)', () => {
  it('sums count times room_places across all travelers', () => {
    expect(countBookedPlaces(exampleTravelers, exampleConfig)).toBe(EXPECTED_ROOM_OCCUPANT_COUNT);
  });
});

describe('legacy regression: DEFAULT_PERSON_TYPES', () => {
  const travelers = { Volwassenen: 2, Kinderen: 1, "Baby's": 1 };

  it('counts room persons and booked places identically (babies are 0-place)', () => {
    expect(countRoomPersons(travelers, DEFAULT_PERSON_TYPES)).toBe(EXPECTED_ROOM_OCCUPANT_COUNT);
    expect(countBookedPlaces(travelers, DEFAULT_PERSON_TYPES)).toBe(EXPECTED_ROOM_OCCUPANT_COUNT);
  });
});

describe('unknown traveler names', () => {
  it('treats an unrecognized name as none/1 place, so it counts as a room person', () => {
    const travelers = { Mystery: 2 };
    expect(countRoomPersons(travelers, exampleConfig)).toBe(2);
    expect(countBookedPlaces(travelers, exampleConfig)).toBe(2);
  });

  it('matches traveler names case- and whitespace-insensitively', () => {
    const travelers = { '  VOLWASSEN  ': 2 };
    expect(countRoomPersons(travelers, exampleConfig)).toBe(2);
    expect(countBookedPlaces(travelers, exampleConfig)).toBe(2);
  });
});
