import 'server-only';

import type { FlightData, ProviderLookup } from '../types';

const SAUDI_AIRLINE = 'Saudia';
const OUTBOUND_DIRECTION = 'heen';

interface DirectionDefaults {
  departure_airport: string;
  arrival_airport: string;
  departure_time: string;
  arrival_time: string;
}

const OUTBOUND_DEFAULTS: DirectionDefaults = {
  departure_airport: 'Amsterdam',
  arrival_airport: 'Jeddah',
  departure_time: '15:55',
  arrival_time: '22:45',
};

const RETURN_DEFAULTS: DirectionDefaults = {
  departure_airport: 'Prince Mohammad bin Abdulaziz Airport',
  arrival_airport: 'Amsterdam',
  departure_time: '09:00',
  arrival_time: '15:00',
};

function getDefaultsForDirection(direction: string): DirectionDefaults {
  return direction === OUTBOUND_DIRECTION ? OUTBOUND_DEFAULTS : RETURN_DEFAULTS;
}

function buildDefaultFlight(carrierCode: string, flightNum: string, direction: string): FlightData {
  const defaults = getDefaultsForDirection(direction);
  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: SAUDI_AIRLINE,
    flight_type: 'direct',
    direction,
    ...defaults,
  };
}

export const staticDefaults: ProviderLookup = async ({ carrierCode, flightNum, direction }) => {
  console.warn(`[static-defaults] filling ${direction} defaults`);
  return buildDefaultFlight(carrierCode, flightNum, direction);
};
