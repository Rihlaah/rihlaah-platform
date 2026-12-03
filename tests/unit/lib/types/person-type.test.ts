import { describe, expect, it } from 'vitest';

import {
  activePersonTypes,
  DEFAULT_PERSON_TYPES,
  normalizePersonType,
  parsePersonsConfig,
  type PersonTypeConfigInput,
  resolvePersonTypes,
  validatePersonType,
} from '@/lib/types/person-type';

// Card #240 slice P1: shared person-type model. DEFAULT_PERSON_TYPES mirrors
// the backend SQL function default_persons_config() so a booking with no
// organization config prices exactly like today.

describe('DEFAULT_PERSON_TYPES', () => {
  it("is Volwassenen/Kinderen/Baby's, all active, none-price, matching sortOrder", () => {
    expect(DEFAULT_PERSON_TYPES).toEqual([
      {
        name: 'Volwassenen',
        description: 'Vanaf 12 jaar',
        active: true,
        sortOrder: 1,
        price_rule: { kind: 'none' },
        room_places: 1,
        label_singular: 'Volwassene',
        category: 'adult',
        min_age: 12,
        max_age: null,
      },
      {
        name: 'Kinderen',
        description: '2 t/m 11 jaar',
        active: true,
        sortOrder: 2,
        price_rule: { kind: 'none' },
        room_places: 1,
        label_singular: 'Kind',
        category: 'child',
        min_age: 2,
        max_age: 11,
      },
      {
        name: "Baby's",
        description: '0 t/m 1 jaar',
        active: true,
        sortOrder: 3,
        price_rule: { kind: 'none' },
        room_places: 0,
        label_singular: 'Baby',
        category: 'infant',
        min_age: 0,
        max_age: 1,
      },
    ]);
  });
});

describe('parsePersonsConfig', () => {
  it('accepts an already-parsed array', () => {
    const input: PersonTypeConfigInput[] = [{ name: 'Volwassenen' }];
    expect(parsePersonsConfig(input)).toBe(input);
  });

  it('parses a JSON string containing an array', () => {
    expect(parsePersonsConfig('[{"name":"Kinderen"}]')).toEqual([{ name: 'Kinderen' }]);
  });

  it('returns null for a JSON string containing an object, not an array', () => {
    expect(parsePersonsConfig('{"name":"Kinderen"}')).toBeNull();
  });

  it('returns null for garbage input', () => {
    const notAnArrayOrString = 42;
    expect(parsePersonsConfig('not json')).toBeNull();
    expect(parsePersonsConfig(null)).toBeNull();
    expect(parsePersonsConfig(undefined)).toBeNull();
    expect(parsePersonsConfig(notAnArrayOrString)).toBeNull();
    expect(parsePersonsConfig({ name: 'Kinderen' })).toBeNull();
  });
});

describe('normalizePersonType', () => {
  it('defaults price_rule to none, room_places to 1, active to true', () => {
    expect(normalizePersonType({ name: 'Senioren' })).toEqual({
      id: undefined,
      name: 'Senioren',
      description: undefined,
      active: true,
      sortOrder: undefined,
      order: undefined,
      price_rule: { kind: 'none' },
      room_places: 1,
      label_singular: undefined,
    });
  });

  it('keeps every field the raw item provides', () => {
    const raw: PersonTypeConfigInput = {
      id: 'pt-1',
      name: 'Kinderen zonder bed',
      description: '2 t/m 6 jaar',
      active: false,
      sortOrder: 4,
      order: 9,
      price_rule: { kind: 'fixed', amount: 1375 },
      room_places: 0,
      label_singular: 'Kind zonder bed',
    };

    expect(normalizePersonType(raw)).toEqual(raw);
  });
});

describe('validatePersonType', () => {
  it('accepts a valid none-rule item', () => {
    expect(validatePersonType({ name: 'Volwassenen', price_rule: { kind: 'none' } })).toEqual([]);
  });

  it('accepts a valid fixed-rule item with 0 room places', () => {
    expect(
      validatePersonType({
        name: 'Kinderen zonder bed',
        price_rule: { kind: 'fixed', amount: 1375 },
        room_places: 0,
      }),
    ).toEqual([]);
  });

  it('accepts a valid discount-rule item with >= 1 room place', () => {
    expect(
      validatePersonType({
        name: 'Kind met bed',
        price_rule: { kind: 'discount', amount: 125 },
        room_places: 1,
      }),
    ).toEqual([]);
  });

  it('rejects an empty name', () => {
    expect(validatePersonType({ name: '  ' })).toContain('Naam is verplicht.');
  });

  it('rejects an unknown price-rule kind', () => {
    const item = {
      name: 'X',
      price_rule: { kind: 'percentage' },
    } as unknown as PersonTypeConfigInput;
    expect(validatePersonType(item)).toContain('Onbekend prijsregeltype: "percentage".');
  });

  it('rejects a fixed rule with a negative amount', () => {
    expect(
      validatePersonType({
        name: 'X',
        price_rule: { kind: 'fixed', amount: -5 },
        room_places: 0,
      }),
    ).toContain('Bedrag moet een getal ≥ 0 zijn.');
  });

  it('rejects a discount rule with a non-numeric amount', () => {
    const item = {
      name: 'X',
      price_rule: { kind: 'discount', amount: '125' },
      room_places: 1,
    } as unknown as PersonTypeConfigInput;
    expect(validatePersonType(item)).toContain('Bedrag moet een getal ≥ 0 zijn.');
  });

  it('rejects non-integer or negative room_places', () => {
    expect(validatePersonType({ name: 'X', room_places: 1.5 })).toContain(
      'Aantal plekken moet een geheel getal ≥ 0 zijn.',
    );
    expect(validatePersonType({ name: 'X', room_places: -1 })).toContain(
      'Aantal plekken moet een geheel getal ≥ 0 zijn.',
    );
  });

  it('rejects a fixed rule with more than 0 room places', () => {
    expect(
      validatePersonType({
        name: 'X',
        price_rule: { kind: 'fixed', amount: 1375 },
        room_places: 1,
      }),
    ).toContain('Een vaste prijs mag geen kamerplek innemen (plekken moet 0 zijn).');
  });

  it('rejects a discount rule with 0 room places', () => {
    expect(
      validatePersonType({
        name: 'X',
        price_rule: { kind: 'discount', amount: 125 },
        room_places: 0,
      }),
    ).toContain('Een korting vereist minstens 1 kamerplek.');
  });
});

describe('resolvePersonTypes', () => {
  const tripOverride: PersonTypeConfigInput[] = [{ name: 'Trip Override', sortOrder: 1 }];
  const orgDefault: PersonTypeConfigInput[] = [{ name: 'Org Default', sortOrder: 1 }];

  it('prefers the trip override when present', () => {
    expect(resolvePersonTypes(tripOverride, orgDefault)[0].name).toBe('Trip Override');
  });

  it('falls back to the org default when the trip has none', () => {
    expect(resolvePersonTypes(null, orgDefault)[0].name).toBe('Org Default');
    expect(resolvePersonTypes(undefined, orgDefault)[0].name).toBe('Org Default');
  });

  it('falls back to DEFAULT_PERSON_TYPES when neither is present', () => {
    expect(resolvePersonTypes(null, null).map((p) => p.name)).toEqual(
      DEFAULT_PERSON_TYPES.map((p) => p.name),
    );
  });

  it('a present but empty trip override array wins over the org default (?? semantics)', () => {
    expect(resolvePersonTypes([], orgDefault)).toEqual([]);
  });

  it('a present but empty org default array wins over DEFAULT_PERSON_TYPES', () => {
    expect(resolvePersonTypes(null, [])).toEqual([]);
  });

  it('sorts by sortOrder, falling back to order, then original index', () => {
    // D has neither sortOrder nor order, so its key is its own array index (0)
    // — placing it before every explicit sortOrder/order value here.
    const config: PersonTypeConfigInput[] = [
      { name: 'D' },
      { name: 'C', order: 3 },
      { name: 'B', sortOrder: 2 },
      { name: 'A', sortOrder: 1 },
    ];

    expect(resolvePersonTypes(config, null).map((p) => p.name)).toEqual(['D', 'A', 'B', 'C']);
  });
});

describe('activePersonTypes', () => {
  it('filters out inactive person types', () => {
    const personTypes = [
      normalizePersonType({ name: 'Active', active: true }),
      normalizePersonType({ name: 'Inactive', active: false }),
    ];

    expect(activePersonTypes(personTypes).map((p) => p.name)).toEqual(['Active']);
  });
});
