import type { Airline, Airport } from '@/lib/types';

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * What a flight currently points at: the FK id (empty when the backfill found
 * no match) plus the legacy text column the database trigger derived — or,
 * for an unmatched row, the text that was there all along.
 */
export interface CurrentReference {
  id: string | null | undefined;
  label: string | null | undefined;
}

/** Suffix marking stored text that no reference row corresponds to. */
const NOT_IN_LIST_SUFFIX = ' (niet in lijst)';

/** The display label for an airport, e.g. "Amsterdam - Amsterdam Airport Schiphol". */
export function airportLabel(airport: Pick<Airport, 'city' | 'name'>): string {
  return `${airport.city} - ${airport.name}`;
}

function sortedByLabel(options: SelectOption[]): SelectOption[] {
  return [...options].sort((first, second) => first.label.localeCompare(second.label, 'nl'));
}

/**
 * Sorts the selectable options a→z and folds in whatever the flight currently
 * references, so an edit form never silently drops a value:
 * - linked to a row that is no longer active → that row is appended;
 * - no id but stored text → a `value=""` option flagged "(niet in lijst)" is
 *   prepended, and saving must omit the id field to keep that text.
 */
function withCurrentReference(
  options: SelectOption[],
  current: CurrentReference | undefined,
): SelectOption[] {
  const sorted = sortedByLabel(options);
  const currentId = current?.id ?? '';
  const currentLabel = current?.label ?? '';

  if (currentId) {
    if (sorted.some((option) => option.value === currentId)) {
      return sorted;
    }
    return [...sorted, { value: currentId, label: currentLabel || currentId }];
  }

  if (currentLabel) {
    return [{ value: '', label: `${currentLabel}${NOT_IN_LIST_SUFFIX}` }, ...sorted];
  }

  return sorted;
}

/** Airport `<select>` options, keyed on the airport id. */
export function airportOptions(airports: Airport[], current?: CurrentReference): SelectOption[] {
  const options = airports.map((airport) => ({
    value: airport.id,
    label: airportLabel(airport),
  }));
  return withCurrentReference(options, current);
}

/** Airline `<select>` options, keyed on the airline id. */
export function airlineOptions(airlines: Airline[], current?: CurrentReference): SelectOption[] {
  const options = airlines.map((airline) => ({ value: airline.id, label: airline.name }));
  return withCurrentReference(options, current);
}

/**
 * Prepends the "Selecteer …" / "Laden…" placeholder, unless the list already
 * carries an empty-valued option (the "(niet in lijst)" fallback) — two
 * options with the same value would make the selection ambiguous.
 */
export function withPlaceholderOption(
  options: SelectOption[],
  placeholder: string,
): SelectOption[] {
  if (options.some((option) => option.value === '')) {
    return options;
  }
  return [{ value: '', label: placeholder }, ...options];
}

function normalized(text: string | null | undefined): string {
  return (text ?? '').trim().toLowerCase();
}

/**
 * Maps a provider-supplied airport name onto a reference id by exact
 * (trimmed, case-insensitive) match on the display label. Returns '' when
 * nothing matches — the user then picks manually; never guess.
 */
export function matchAirportIdByLabel(
  airports: Airport[],
  text: string | null | undefined,
): string {
  const needle = normalized(text);
  if (!needle) {
    return '';
  }
  return airports.find((airport) => normalized(airportLabel(airport)) === needle)?.id ?? '';
}

/** Airline counterpart of `matchAirportIdByLabel`, matching on the name. */
export function matchAirlineIdByName(airlines: Airline[], text: string | null | undefined): string {
  const needle = normalized(text);
  if (!needle) {
    return '';
  }
  return airlines.find((airline) => normalized(airline.name) === needle)?.id ?? '';
}

/** The subset of `trip_flights` reference columns the app writes. */
export interface FlightReferenceIds {
  departure_airport_id?: string;
  arrival_airport_id?: string;
  airline_id?: string;
}

/**
 * Drops every empty reference id from a write payload. An omitted field leaves
 * the column — and therefore the trigger-derived text a NULL-id row still
 * displays — untouched, which sending `null` would not.
 */
export function nonEmptyFlightReferenceIds(ids: {
  departure_airport_id?: string | null;
  arrival_airport_id?: string | null;
  airline_id?: string | null;
}): FlightReferenceIds {
  const payload: FlightReferenceIds = {};
  if (ids.departure_airport_id) {
    payload.departure_airport_id = ids.departure_airport_id;
  }
  if (ids.arrival_airport_id) {
    payload.arrival_airport_id = ids.arrival_airport_id;
  }
  if (ids.airline_id) {
    payload.airline_id = ids.airline_id;
  }
  return payload;
}
