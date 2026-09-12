import { describe, expect, it } from 'vitest';

import {
  airlineOptions,
  airportLabel,
  airportOptions,
  matchAirlineIdByName,
  matchAirportIdByLabel,
  nonEmptyFlightReferenceIds,
  withPlaceholderOption,
} from '@/lib/utils/flight-options';

import type { Airline, Airport } from '@/lib/types';

function buildAirport(overrides: Partial<Airport>): Airport {
  return {
    id: 'airport-1',
    name: 'Amsterdam Airport Schiphol',
    city: 'Amsterdam',
    country: 'Nederland',
    iata_code: 'AMS',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function buildAirline(overrides: Partial<Airline>): Airline {
  return {
    id: 'airline-1',
    name: 'KLM Royal Dutch Airlines',
    iata_code: 'KL',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

const schiphol = buildAirport({ id: 'ams', city: 'Amsterdam', name: 'Amsterdam Airport Schiphol' });
const jeddah = buildAirport({ id: 'jed', city: 'Jeddah', name: 'King Abdulaziz International' });
const brussels = buildAirport({ id: 'bru', city: 'Brussel', name: 'Brussels Airport' });

const klm = buildAirline({ id: 'kl', name: 'KLM Royal Dutch Airlines' });
const saudia = buildAirline({ id: 'sv', name: 'Saudia' });
const emirates = buildAirline({ id: 'ek', name: 'Emirates' });

describe('airportLabel', () => {
  it('joins city and name with a dash', () => {
    expect(airportLabel(schiphol)).toBe('Amsterdam - Amsterdam Airport Schiphol');
  });

  it('accepts a bare city/name pair', () => {
    expect(airportLabel({ city: 'Medina', name: 'Prince Mohammad Bin Abdulaziz' })).toBe(
      'Medina - Prince Mohammad Bin Abdulaziz',
    );
  });
});

describe('airportOptions', () => {
  it('maps airports to id-valued options labelled "city - name"', () => {
    expect(airportOptions([schiphol])).toEqual([
      { value: 'ams', label: 'Amsterdam - Amsterdam Airport Schiphol' },
    ]);
  });

  it('sorts options a to z by label', () => {
    expect(airportOptions([jeddah, schiphol, brussels]).map((option) => option.label)).toEqual([
      'Amsterdam - Amsterdam Airport Schiphol',
      'Brussel - Brussels Airport',
      'Jeddah - King Abdulaziz International',
    ]);
  });

  it('leaves the list untouched when the current id is already active', () => {
    const options = airportOptions([schiphol, jeddah], {
      id: 'ams',
      label: 'Amsterdam - Amsterdam Airport Schiphol',
    });
    expect(options).toHaveLength(2);
    expect(options.filter((option) => option.value === 'ams')).toHaveLength(1);
  });

  it('appends a linked airport that is no longer active', () => {
    const options = airportOptions([schiphol], {
      id: 'old',
      label: 'Rotterdam - Rotterdam The Hague Airport',
    });
    expect(options).toEqual([
      { value: 'ams', label: 'Amsterdam - Amsterdam Airport Schiphol' },
      { value: 'old', label: 'Rotterdam - Rotterdam The Hague Airport' },
    ]);
  });

  it('falls back to the id when a linked inactive airport has no stored text', () => {
    const options = airportOptions([schiphol], { id: 'old', label: null });
    expect(options[1]).toEqual({ value: 'old', label: 'old' });
  });

  it('prepends stored text flagged "(niet in lijst)" when the id is missing', () => {
    const options = airportOptions([schiphol], { id: '', label: 'Weeze - Airport Weeze' });
    expect(options[0]).toEqual({ value: '', label: 'Weeze - Airport Weeze (niet in lijst)' });
    expect(options[1]).toEqual({ value: 'ams', label: 'Amsterdam - Amsterdam Airport Schiphol' });
  });

  it('treats a null id with stored text as unmatched', () => {
    const options = airportOptions([], { id: null, label: 'Weeze - Airport Weeze' });
    expect(options).toEqual([{ value: '', label: 'Weeze - Airport Weeze (niet in lijst)' }]);
  });

  it('adds nothing when neither an id nor stored text is present', () => {
    expect(airportOptions([schiphol], { id: '', label: '' })).toEqual([
      { value: 'ams', label: 'Amsterdam - Amsterdam Airport Schiphol' },
    ]);
  });

  it('returns an empty list when reference data failed to load', () => {
    expect(airportOptions([])).toEqual([]);
  });

  it('does not mutate the input array', () => {
    const airports = [jeddah, schiphol];
    airportOptions(airports);
    expect(airports[0]).toBe(jeddah);
  });
});

describe('airlineOptions', () => {
  it('maps airlines to id-valued options labelled by name', () => {
    expect(airlineOptions([saudia])).toEqual([{ value: 'sv', label: 'Saudia' }]);
  });

  it('sorts options a to z by name', () => {
    expect(airlineOptions([saudia, klm, emirates]).map((option) => option.label)).toEqual([
      'Emirates',
      'KLM Royal Dutch Airlines',
      'Saudia',
    ]);
  });

  it('appends a linked airline that is no longer active', () => {
    expect(airlineOptions([saudia], { id: 'old', label: 'Alitalia' })).toEqual([
      { value: 'sv', label: 'Saudia' },
      { value: 'old', label: 'Alitalia' },
    ]);
  });

  it('prepends stored text flagged "(niet in lijst)" when the id is missing', () => {
    expect(airlineOptions([saudia], { id: undefined, label: 'Onbekende Airline' })[0]).toEqual({
      value: '',
      label: 'Onbekende Airline (niet in lijst)',
    });
  });
});

describe('withPlaceholderOption', () => {
  it('prepends the placeholder to a plain list', () => {
    expect(withPlaceholderOption([{ value: 'ams', label: 'Amsterdam' }], 'Selecteer')).toEqual([
      { value: '', label: 'Selecteer' },
      { value: 'ams', label: 'Amsterdam' },
    ]);
  });

  it('skips the placeholder when an empty-valued option already exists', () => {
    const options = [{ value: '', label: 'Weeze (niet in lijst)' }];
    expect(withPlaceholderOption(options, 'Selecteer')).toEqual(options);
  });

  it('prepends the placeholder to an empty list', () => {
    expect(withPlaceholderOption([], 'Laden…')).toEqual([{ value: '', label: 'Laden…' }]);
  });
});

describe('matchAirportIdByLabel', () => {
  it('matches the exact display label', () => {
    expect(matchAirportIdByLabel([schiphol, jeddah], 'Jeddah - King Abdulaziz International')).toBe(
      'jed',
    );
  });

  it('matches case-insensitively and ignores surrounding whitespace', () => {
    expect(matchAirportIdByLabel([schiphol], '  amsterdam - AMSTERDAM AIRPORT SCHIPHOL ')).toBe(
      'ams',
    );
  });

  it('returns an empty string for a partial match rather than guessing', () => {
    expect(matchAirportIdByLabel([schiphol], 'Amsterdam')).toBe('');
  });

  it('returns an empty string when nothing matches', () => {
    expect(matchAirportIdByLabel([schiphol], 'Weeze - Airport Weeze')).toBe('');
  });

  it('returns an empty string for null, undefined and blank text', () => {
    expect(matchAirportIdByLabel([schiphol], null)).toBe('');
    expect(matchAirportIdByLabel([schiphol], undefined)).toBe('');
    expect(matchAirportIdByLabel([schiphol], '   ')).toBe('');
  });
});

describe('matchAirlineIdByName', () => {
  it('matches the exact airline name', () => {
    expect(matchAirlineIdByName([klm, saudia], 'Saudia')).toBe('sv');
  });

  it('matches case-insensitively and ignores surrounding whitespace', () => {
    expect(matchAirlineIdByName([klm], ' klm royal dutch airlines ')).toBe('kl');
  });

  it('returns an empty string when nothing matches', () => {
    expect(matchAirlineIdByName([klm], 'Ryanair')).toBe('');
  });

  it('returns an empty string for blank text', () => {
    expect(matchAirlineIdByName([klm], '')).toBe('');
  });
});

describe('nonEmptyFlightReferenceIds', () => {
  it('keeps every populated id', () => {
    expect(
      nonEmptyFlightReferenceIds({
        departure_airport_id: 'ams',
        arrival_airport_id: 'jed',
        airline_id: 'sv',
      }),
    ).toEqual({ departure_airport_id: 'ams', arrival_airport_id: 'jed', airline_id: 'sv' });
  });

  it('omits empty-string ids so the stored text is preserved', () => {
    expect(
      nonEmptyFlightReferenceIds({
        departure_airport_id: 'ams',
        arrival_airport_id: '',
        airline_id: '',
      }),
    ).toEqual({ departure_airport_id: 'ams' });
  });

  it('omits null and undefined ids', () => {
    expect(
      nonEmptyFlightReferenceIds({ departure_airport_id: null, arrival_airport_id: undefined }),
    ).toEqual({});
  });

  it('never emits a null value for an omitted reference', () => {
    const payload = nonEmptyFlightReferenceIds({ airline_id: null });
    expect(Object.keys(payload)).toEqual([]);
    expect('airline_id' in payload).toBe(false);
  });
});
