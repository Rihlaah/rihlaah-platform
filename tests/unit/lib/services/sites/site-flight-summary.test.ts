import { describe, expect, it } from 'vitest';

import { toFlightsSummary } from '@/lib/services/sites/site-flight-summary';

import type { SiteFlightRow } from '@/lib/repositories/sites/site-itinerary-repository';

// Trip cards: the outbound and return flight of a trip in one summary each.

function leg(overrides: Partial<SiteFlightRow> = {}): SiteFlightRow {
  return {
    flight_type: 'heen',
    leg_order: 1,
    connection_type: 'direct',
    airline: 'Saudia',
    flight_number: 'SV 1',
    departure_date: '2099-03-01',
    departure_time: '10:00:00',
    departure_time_zone: 'Europe/Amsterdam',
    departure_airport: 'AMS',
    arrival_time: '18:00:00',
    arrival_time_zone: 'Asia/Riyadh',
    arrival_airport: 'JED',
    departure_airport_ref: { city: 'Amsterdam', iata_code: 'AMS' },
    arrival_airport_ref: { city: 'Jeddah', iata_code: 'JED' },
    airline_ref: { iata_code: 'SV', image_url: 'https://cdn.test/sv.png' },
    ...overrides,
  };
}

describe('toFlightsSummary', () => {
  it('summarises a direct single leg', () => {
    expect(toFlightsSummary([leg()]).outbound).toEqual({
      departure_date: '2099-03-01',
      departure_city: 'Amsterdam',
      departure_iata: 'AMS',
      arrival_city: 'Jeddah',
      arrival_iata: 'JED',
      connection_type: 'direct',
      stopover_cities: [],
      airline: 'Saudia',
      airline_iata: 'SV',
      airline_image_url: 'https://cdn.test/sv.png',
    });
  });

  it('uses the first leg to depart and the last leg to arrive, with the stopover city', () => {
    const rows = [
      leg({
        leg_order: 2,
        departure_date: '2099-03-02',
        departure_airport_ref: { city: 'Istanbul', iata_code: 'IST' },
        arrival_airport_ref: { city: 'Jeddah', iata_code: 'JED' },
        airline: 'Turkish',
        airline_ref: { iata_code: 'TK', image_url: 'https://cdn.test/tk.png' },
      }),
      leg({
        leg_order: 1,
        arrival_airport_ref: { city: 'Istanbul', iata_code: 'IST' },
        airline: 'Pegasus',
        airline_ref: { iata_code: 'PC', image_url: null },
      }),
    ];

    expect(toFlightsSummary(rows).outbound).toMatchObject({
      departure_city: 'Amsterdam',
      departure_date: '2099-03-01',
      arrival_city: 'Jeddah',
      arrival_iata: 'JED',
      connection_type: 'met_overstap',
      stopover_cities: ['Istanbul'],
      airline: 'Pegasus',
      airline_iata: 'PC',
      airline_image_url: null,
    });
  });

  it('is met_overstap when any leg says so', () => {
    const rows = [leg({ connection_type: 'met_overstap' })];

    expect(toFlightsSummary(rows).outbound?.connection_type).toBe('met_overstap');
  });

  it('is null for an unknown connection type', () => {
    expect(toFlightsSummary([leg({ connection_type: 'weird' })]).outbound?.connection_type).toBe(
      null,
    );
    expect(toFlightsSummary([leg({ connection_type: null })]).outbound?.connection_type).toBe(null);
  });

  it('has no outbound and no return without flights', () => {
    expect(toFlightsSummary([])).toEqual({ outbound: null, return: null });
  });

  it('summarises a return flight alone', () => {
    const summary = toFlightsSummary([leg({ flight_type: 'terug' })]);

    expect(summary.outbound).toBeNull();
    expect(summary.return?.departure_city).toBe('Amsterdam');
  });

  it('ignores flights of another kind', () => {
    expect(toFlightsSummary([leg({ flight_type: 'binnenland' })])).toEqual({
      outbound: null,
      return: null,
    });
  });

  it('puts a leg without leg_order last', () => {
    const rows = [
      leg({ leg_order: null, departure_airport_ref: { city: 'Rotterdam', iata_code: 'RTM' } }),
      leg({ leg_order: 1 }),
    ];

    expect(toFlightsSummary(rows).outbound?.departure_city).toBe('Amsterdam');
  });

  it('answers null for missing airport and airline details', () => {
    const rows = [leg({ departure_airport_ref: null, airline: null, airline_ref: null })];

    expect(toFlightsSummary(rows).outbound).toMatchObject({
      departure_city: null,
      departure_iata: null,
      airline: null,
      airline_iata: null,
      airline_image_url: null,
    });
  });
});
