export interface FlightData {
  flight_number: string;
  airline: string;
  departure_airport: string;
  departure_time: string;
  arrival_airport: string;
  arrival_time: string;
  /** IANA zone of the departure airport, when the provider reports it (FlightAware). */
  departure_time_zone?: string;
  /** IANA zone of the arrival airport, when the provider reports it (FlightAware). */
  arrival_time_zone?: string;
  flight_type: string;
  direction: string;
}

export class FlightLookupError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'FlightLookupError';
  }
}

export interface ParsedFlightNumber {
  carrierCode: string;
  flightNum: string;
}

export interface ProviderLookupInput {
  carrierCode: string;
  flightNum: string;
  date: string;
  direction: string;
}

export type ProviderLookup = (input: ProviderLookupInput) => Promise<FlightData | null>;
