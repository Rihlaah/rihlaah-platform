'use server';

import {
  type FlightData,
  FlightLookupError,
  lookupFlight,
} from '@/lib/services/flight/flight-lookup-service';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const HTTP_UNAUTHORIZED = 401;
const HTTP_INTERNAL_ERROR = 500;

export interface FlightLookupActionInput {
  flightNumber: string;
  date: string | null;
  direction: string;
}

export interface FlightLookupActionResult {
  ok: boolean;
  data?: FlightData;
  error?: string;
  statusCode?: number;
}

async function requireAuthenticatedUser(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new FlightLookupError('Niet geautoriseerd', HTTP_UNAUTHORIZED);
  }
}

function toErrorResult(error: unknown): FlightLookupActionResult {
  if (error instanceof FlightLookupError) {
    return { ok: false, error: error.message, statusCode: error.statusCode };
  }
  console.error('[flight-lookup] unexpected error:', error);
  return {
    ok: false,
    error: 'Er is een fout opgetreden bij het ophalen van de vluchtgegevens',
    statusCode: HTTP_INTERNAL_ERROR,
  };
}

export async function lookupFlightAction(
  input: FlightLookupActionInput,
): Promise<FlightLookupActionResult> {
  try {
    await requireAuthenticatedUser();
    const data = await lookupFlight({
      rawFlightNumber: input.flightNumber,
      rawDate: input.date,
      direction: input.direction,
    });
    return { ok: true, data };
  } catch (error) {
    return toErrorResult(error);
  }
}
