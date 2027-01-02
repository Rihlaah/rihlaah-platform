import { useState } from 'react';

import { lookupFlightAction } from '@/lib/actions/flight-lookup';
import { useActiveAirlines, useActiveAirports } from '@/hooks/queries/useReferenceData';

import { journeyOf, parseFlightNumbers } from '../domain/flight-journey';
import { incompleteFlights, lookUpJourney, withJourney } from '../domain/flight-lookup';

import type { JourneyResult, LookUpFlight } from '../domain/flight-lookup';
import type { Direction, TripCreationData } from '../domain/wizard-data';
import type { UpdateTrip } from './use-trip-wizard';

const HTTP_UNAUTHORIZED = 401;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_INTERNAL_ERROR = 500;

export type LookupMessage =
  { key: 'needNumberAndDate' | 'lookupFailed' } | { key: 'notFound'; numbers: string[] };

interface JourneyLookupInput {
  direction: Direction;
  data: TripCreationData;
  update: UpdateTrip;
  onSessionExpired: () => void;
  /** Flights that have to be completed by hand. */
  onIncomplete: (indexes: number[]) => void;
}

/** Asks one flight at a time and remembers why it got no answer. */
function createLookUp(direction: Direction) {
  const failure = { isSignedOut: false, isUnavailable: false };
  const lookUp: LookUpFlight = async (flightNumber, date) => {
    try {
      const result = await lookupFlightAction({ flightNumber, date, direction });
      const status = result.statusCode ?? 0;
      failure.isSignedOut ||= status === HTTP_UNAUTHORIZED;
      failure.isUnavailable ||= status === HTTP_TOO_MANY_REQUESTS || status >= HTTP_INTERNAL_ERROR;
      return result.ok && result.data ? result.data : null;
    } catch {
      failure.isUnavailable = true;
      return null;
    }
  };
  return { lookUp, failure };
}

function messageFor({ notFound }: JourneyResult, isUnavailable: boolean): LookupMessage | null {
  if (notFound.length === 0) {
    return null;
  }
  return isUnavailable ? { key: 'lookupFailed' } : { key: 'notFound', numbers: notFound };
}

export function useJourneyLookup(input: JourneyLookupInput) {
  const { direction, data, update, onSessionExpired, onIncomplete } = input;
  const { data: airports = [], isLoading: areAirportsLoading } = useActiveAirports();
  const { data: airlines = [], isLoading: areAirlinesLoading } = useActiveAirlines();
  const [isFetching, setIsFetching] = useState(false);
  const [message, setMessage] = useState<LookupMessage | null>(null);

  const fetchJourney = async (): Promise<void> => {
    const current = journeyOf(data, direction);
    const numbers = parseFlightNumbers(data.flight_numbers[direction]);
    const date = current[0]?.flight_date;
    if (numbers.length === 0 || !date) {
      setMessage({ key: 'needNumberAndDate' });
      return;
    }
    setIsFetching(true);
    setMessage(null);
    const { lookUp, failure } = createLookUp(direction);
    const references = { airports, airlines };
    const result = await lookUpJourney({ numbers, date, current, references, lookUp });
    setIsFetching(false);
    if (failure.isSignedOut) {
      onSessionExpired();
      return;
    }
    update((previous) => withJourney(previous, direction, result.segments));
    onIncomplete(incompleteFlights(result.segments));
    setMessage(messageFor(result, failure.isUnavailable));
  };

  const isBusy = isFetching || areAirportsLoading || areAirlinesLoading;
  return { fetchJourney, isFetching, isBusy, message };
}
