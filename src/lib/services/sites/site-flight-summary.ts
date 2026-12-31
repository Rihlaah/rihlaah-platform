import { directionOf } from './site-itinerary-mappers';

import type { SiteFlightRow } from '@/lib/repositories/sites/site-itinerary-repository';

// Trip cards: GET /trips summarises the outbound and the return flight of a
// trip. The first leg (lowest leg_order) gives the departure, the last leg the
// arrival; every leg but the last names a stopover city.

export type SiteFlightDirection = 'outbound' | 'return';
type ConnectionType = 'direct' | 'met_overstap' | null;

export interface SiteFlightSummary {
  departure_date: string | null;
  departure_city: string | null;
  departure_iata: string | null;
  arrival_city: string | null;
  arrival_iata: string | null;
  connection_type: ConnectionType;
  stopover_cities: string[];
  airline: string | null;
  airline_iata: string | null;
  airline_image_url: string | null;
}

export interface SiteFlightsSummary {
  outbound: SiteFlightSummary | null;
  return: SiteFlightSummary | null;
}

const LAST_POSITION = Number.MAX_SAFE_INTEGER;

function inLegOrder(legs: SiteFlightRow[]): SiteFlightRow[] {
  return [...legs].sort(
    (first, second) => (first.leg_order ?? LAST_POSITION) - (second.leg_order ?? LAST_POSITION),
  );
}

function connectionTypeOf(legs: SiteFlightRow[]): ConnectionType {
  if (legs.length > 1 || legs.some((leg) => leg.connection_type === 'met_overstap')) {
    return 'met_overstap';
  }
  return legs[0].connection_type === 'direct' ? 'direct' : null;
}

function departureOf(first: SiteFlightRow) {
  return {
    departure_date: first.departure_date ?? null,
    departure_city: first.departure_airport_ref?.city ?? null,
    departure_iata: first.departure_airport_ref?.iata_code ?? null,
  };
}

function arrivalOf(last: SiteFlightRow) {
  return {
    arrival_city: last.arrival_airport_ref?.city ?? null,
    arrival_iata: last.arrival_airport_ref?.iata_code ?? null,
  };
}

function stopoverCitiesOf(legs: SiteFlightRow[]): string[] {
  return legs
    .slice(0, -1)
    .map((leg) => leg.arrival_airport_ref?.city)
    .filter((city): city is string => Boolean(city));
}

function toDirectionSummary(unorderedLegs: SiteFlightRow[]): SiteFlightSummary {
  const legs = inLegOrder(unorderedLegs);
  const first = legs[0];
  return {
    ...departureOf(first),
    ...arrivalOf(legs[legs.length - 1]),
    connection_type: connectionTypeOf(legs),
    stopover_cities: stopoverCitiesOf(legs),
    airline: first.airline ?? null,
    airline_iata: first.airline_ref?.iata_code ?? null,
    airline_image_url: first.airline_ref?.image_url ?? null,
  };
}

function summaryOf(legs: SiteFlightRow[], direction: SiteFlightDirection) {
  const ofDirection = legs.filter((leg) => directionOf(leg.flight_type) === direction);
  return ofDirection.length > 0 ? toDirectionSummary(ofDirection) : null;
}

export function toFlightsSummary(legs: SiteFlightRow[]): SiteFlightsSummary {
  return { outbound: summaryOf(legs, 'outbound'), return: summaryOf(legs, 'return') };
}
