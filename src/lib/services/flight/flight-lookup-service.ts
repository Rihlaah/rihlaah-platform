import 'server-only';

import { convertDateToYYYYMMDD, parseFlightNumber } from './normalize';
import { lookupAcrossProviders } from './providers/chain';
import { FlightLookupError } from './types';

import type { FlightData } from './types';

export type { FlightData } from './types';
export { FlightLookupError } from './types';

const HTTP_BAD_REQUEST = 400;

interface FlightLookupParams {
  rawFlightNumber: string;
  rawDate: string | null;
  direction: string;
}

function normalizeRequest(params: FlightLookupParams): {
  carrierCode: string;
  flightNum: string;
  date: string;
} {
  const date = convertDateToYYYYMMDD(params.rawDate);
  if (!params.rawFlightNumber || !date) {
    throw new FlightLookupError('Vul zowel vluchtnummer als datum in', HTTP_BAD_REQUEST);
  }
  const { carrierCode, flightNum } = parseFlightNumber(params.rawFlightNumber);
  return { carrierCode, flightNum, date };
}

export async function lookupFlight(params: FlightLookupParams): Promise<FlightData> {
  const { carrierCode, flightNum, date } = normalizeRequest(params);
  return lookupAcrossProviders({
    carrierCode,
    flightNum,
    date,
    direction: params.direction,
  });
}
