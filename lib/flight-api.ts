// Flight API integration using AviationStack (free tier: 1000 requests/month)
const AVIATION_STACK_API_KEY = process.env.AVIATION_STACK_API_KEY || 'your_api_key_here';
const AVIATION_STACK_BASE_URL = 'http://api.aviationstack.com/v1';

// Flight data interface
export interface FlightData {
  flight_number: string;
  airline: string;
  departure_airport: string;
  arrival_airport: string;
  departure_time: string;
  flight_type: 'direct' | 'met_overstap';
  direction: 'heen' | 'terug';
}

// API response interface
interface AviationStackResponse {
  data: Array<{
    flight: {
      number: string;
      iata: string;
      icao: string;
    };
    airline: {
      name: string;
      iata: string;
      icao: string;
    };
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
  }>;
  pagination: {
    limit: number;
    offset: number;
    count: number;
    total: number;
  };
}

// Get flight data by flight number
export const getFlightByNumber = async (
  flightNumber: string,
  direction: 'heen' | 'terug' = 'heen',
): Promise<FlightData | null> => {
  try {
    const response = await fetch(
      `${AVIATION_STACK_BASE_URL}/flights?access_key=${AVIATION_STACK_API_KEY}&flight_iata=${flightNumber}&limit=1`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      },
    );

    if (!response.ok) {
      console.error('AviationStack API error:', response.status, response.statusText);
      return null;
    }

    const data: AviationStackResponse = await response.json();

    if (!data.data || data.data.length === 0) {
      return null;
    }

    const flight = data.data[0];

    // Format the flight data
    const flightData: FlightData = {
      flight_number: flight.flight.iata || flight.flight.number,
      airline: flight.airline.name,
      departure_airport: flight.departure.airport,
      arrival_airport: flight.arrival.airport,
      departure_time: formatTime(flight.departure.scheduled),
      flight_type: 'direct', // AviationStack doesn't provide this info directly
      direction: direction,
    };

    return flightData;
  } catch (error) {
    console.error('Error fetching flight data:', error);
    return null;
  }
};

// Search flights by partial flight number
export const searchFlightsByNumber = async (
  partialNumber: string,
  direction: 'heen' | 'terug' = 'heen',
): Promise<FlightData[]> => {
  try {
    const response = await fetch(
      `${AVIATION_STACK_BASE_URL}/flights?access_key=${AVIATION_STACK_API_KEY}&flight_iata=${partialNumber}&limit=10`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      },
    );

    if (!response.ok) {
      console.error('AviationStack API error:', response.status, response.statusText);
      return [];
    }

    const data: AviationStackResponse = await response.json();

    if (!data.data || data.data.length === 0) {
      return [];
    }

    return data.data.map((flight) => ({
      flight_number: flight.flight.iata || flight.flight.number,
      airline: flight.airline.name,
      departure_airport: flight.departure.airport,
      arrival_airport: flight.arrival.airport,
      departure_time: formatTime(flight.departure.scheduled),
      flight_type: 'direct' as const,
      direction: direction,
    }));
  } catch (error) {
    console.error('Error searching flights:', error);
    return [];
  }
};

// Get live flight data (for real-time tracking)
export const getLiveFlightData = async (flightNumber: string): Promise<FlightData | null> => {
  try {
    const response = await fetch(
      `${AVIATION_STACK_BASE_URL}/flights?access_key=${AVIATION_STACK_API_KEY}&flight_iata=${flightNumber}&limit=1`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      },
    );

    if (!response.ok) {
      console.error('AviationStack API error:', response.status, response.statusText);
      return null;
    }

    const data: AviationStackResponse = await response.json();

    if (!data.data || data.data.length === 0) {
      return null;
    }

    const flight = data.data[0];

    return {
      flight_number: flight.flight.iata || flight.flight.number,
      airline: flight.airline.name,
      departure_airport: flight.departure.airport,
      arrival_airport: flight.arrival.airport,
      departure_time: formatTime(
        flight.departure.actual || flight.departure.estimated || flight.departure.scheduled,
      ),
      flight_type: 'direct',
      direction: 'heen', // This would need to be determined by context
    };
  } catch (error) {
    console.error('Error fetching live flight data:', error);
    return null;
  }
};

// Helper function to format time
const formatTime = (timeString: string): string => {
  try {
    const date = new Date(timeString);
    return date.toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch (_error) {
    const FALLBACK_TIME_LENGTH = 5;
    return timeString.substring(0, FALLBACK_TIME_LENGTH);
  }
};

// Fallback to local database if API fails
export const getFlightWithFallback = async (
  flightNumber: string,
  direction: 'heen' | 'terug' = 'heen',
): Promise<FlightData | null> => {
  // Try API first
  const apiResult = await getFlightByNumber(flightNumber, direction);
  if (apiResult) {
    return apiResult;
  }

  // Fallback to local database
  const { getFlightByNumber: getLocalFlight } = await import('@/lib/constants/airports');
  return getLocalFlight(flightNumber, direction) as FlightData | null;
};
