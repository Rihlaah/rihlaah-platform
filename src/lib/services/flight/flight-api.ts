import { buildApiUrl, fetchAviationStack } from './aviation-stack-client';

export interface FlightData {
  flight_number: string;
  airline: string;
  departure_airport: string;
  arrival_airport: string;
  departure_time: string;
  flight_type: 'direct' | 'met_overstap';
  direction: 'heen' | 'terug';
}

interface AviationStackFlight {
  flight: { number: string; iata: string; icao: string };
  airline: { name: string; iata: string; icao: string };
  departure: {
    airport: string;
    timezone: string;
    iata: string;
    icao: string;
    scheduled: string;
    estimated: string;
    actual: string | null;
    delay: number | null;
  };
  arrival: {
    airport: string;
    timezone: string;
    iata: string;
    icao: string;
    scheduled: string;
    estimated: string;
    actual: string | null;
    delay: number | null;
  };
  flight_status: string;
}

interface AviationStackResponse {
  data: AviationStackFlight[];
  pagination: { limit: number; offset: number; count: number; total: number };
}

function formatTime(timeString: string): string {
  try {
    const date = new Date(timeString);
    return date.toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    const FALLBACK_TIME_LENGTH = 5;
    return timeString.substring(0, FALLBACK_TIME_LENGTH);
  }
}

function mapFlightToData(flight: AviationStackFlight, direction: 'heen' | 'terug'): FlightData {
  return {
    flight_number: flight.flight.iata || flight.flight.number,
    airline: flight.airline.name,
    departure_airport: flight.departure.airport,
    arrival_airport: flight.arrival.airport,
    departure_time: formatTime(flight.departure.scheduled),
    flight_type: 'direct',
    direction,
  };
}

export async function getFlightByNumber(
  flightNumber: string,
  direction: 'heen' | 'terug' = 'heen',
): Promise<FlightData | null> {
  try {
    const url = buildApiUrl('flights', { flight_iata: flightNumber, limit: '1' });
    const data = await fetchAviationStack<AviationStackResponse>(url);
    if (!data?.data?.length) {
      return null;
    }
    return mapFlightToData(data.data[0], direction);
  } catch (error: unknown) {
    console.error('Error fetching flight data:', error);
    return null;
  }
}

export async function searchFlightsByNumber(
  partialNumber: string,
  direction: 'heen' | 'terug' = 'heen',
): Promise<FlightData[]> {
  try {
    const url = buildApiUrl('flights', { flight_iata: partialNumber, limit: '10' });
    const data = await fetchAviationStack<AviationStackResponse>(url);
    if (!data?.data?.length) {
      return [];
    }
    return data.data.map((flight) => mapFlightToData(flight, direction));
  } catch (error: unknown) {
    console.error('Error searching flights:', error);
    return [];
  }
}

export async function getLiveFlightData(flightNumber: string): Promise<FlightData | null> {
  try {
    const url = buildApiUrl('flights', { flight_iata: flightNumber, limit: '1' });
    const data = await fetchAviationStack<AviationStackResponse>(url);
    if (!data?.data?.length) {
      return null;
    }

    const flight = data.data[0];
    const departureTime =
      flight.departure.actual || flight.departure.estimated || flight.departure.scheduled;

    return {
      flight_number: flight.flight.iata || flight.flight.number,
      airline: flight.airline.name,
      departure_airport: flight.departure.airport,
      arrival_airport: flight.arrival.airport,
      departure_time: formatTime(departureTime),
      flight_type: 'direct',
      direction: 'heen',
    };
  } catch (error: unknown) {
    console.error('Error fetching live flight data:', error);
    return null;
  }
}

export async function getFlightWithFallback(
  flightNumber: string,
  direction: 'heen' | 'terug' = 'heen',
): Promise<FlightData | null> {
  const apiResult = await getFlightByNumber(flightNumber, direction);
  if (apiResult) {
    return apiResult;
  }

  const { getFlightByNumber: getLocalFlight } = await import('@/lib/constants/airports');
  return getLocalFlight(flightNumber, direction) as FlightData | null;
}
