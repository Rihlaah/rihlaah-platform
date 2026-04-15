export interface FlightData {
  flight_number: string;
  airline: string;
  departure_airport: string;
  departure_time: string;
  arrival_airport: string;
  arrival_time: string;
  flight_type: string;
  direction: string;
}

interface ParsedFlightNumber {
  carrierCode: string;
  flightNum: string;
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

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const TIME_START_INDEX = 11;
const TIME_END_INDEX = 16;
const REGEX_CARRIER_GROUP = 1;
const REGEX_FLIGHT_GROUP = 2;
const DATE_PARTS_COUNT = 3;

const AIRLINES: Record<string, string> = {
  KL: 'KLM Royal Dutch Airlines',
  SV: 'Saudia',
  QR: 'Qatar Airways',
  EK: 'Emirates',
  XY: 'flynas',
  HV: 'Transavia',
  TK: 'Turkish Airlines',
  LH: 'Lufthansa',
  BA: 'British Airways',
  AF: 'Air France',
};

const AIRPORT_NAMES: Record<string, string> = {
  AMS: 'Amsterdam - Amsterdam Airport Schiphol',
  JED: 'Jeddah - King Abdulaziz International Airport',
  MED: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
  RUH: 'Riyadh - King Khalid International Airport',
  DMM: 'Dammam - King Fahd International Airport',
  DOH: 'Doha - Hamad International Airport',
  DXB: 'Dubai - Dubai International Airport',
  AUH: 'Abu Dhabi - Abu Dhabi International Airport',
  SHJ: 'Sharjah - Sharjah International Airport',
  KWI: 'Kuwait City - Kuwait International Airport',
  BAH: 'Manama - Bahrain International Airport',
  MCT: 'Muscat - Muscat International Airport',
  CAI: 'Cairo - Cairo International Airport',
  CMN: 'Casablanca - Mohammed V International Airport',
  AMM: 'Amman - Queen Alia International Airport',
  BEY: 'Beirut - Beirut Rafic Hariri International Airport',
  KHI: 'Karachi - Jinnah International Airport',
  LHE: 'Lahore - Allama Iqbal International Airport',
  ISB: 'Islamabad - Islamabad International Airport',
  DAC: 'Dhaka - Hazrat Shahjalal International Airport',
  BOM: 'Mumbai - Chhatrapati Shivaji Maharaj International Airport',
  DEL: 'Delhi - Indira Gandhi International Airport',
  CGK: 'Jakarta - Soekarno-Hatta International Airport',
  KUL: 'Kuala Lumpur - Kuala Lumpur International Airport',
  SIN: 'Singapore - Singapore Changi Airport',
  BKK: 'Bangkok - Suvarnabhumi Airport',
  MNL: 'Manila - Ninoy Aquino International Airport',
  LOS: 'Lagos - Murtala Muhammed International Airport',
  ACC: 'Accra - Kotoka International Airport',
  IST: 'Istanbul - Istanbul Airport',
  SAW: 'Istanbul - Sabiha Gokcen Airport',
  ESB: 'Ankara - Esenboga Airport',
  LHR: 'London - London Heathrow Airport',
  LGW: 'London - London Gatwick Airport',
  STN: 'London - London Stansted Airport',
  MAN: 'Manchester - Manchester Airport',
  CDG: 'Paris - Charles de Gaulle Airport',
  ORY: 'Paris - Orly Airport',
  FRA: 'Frankfurt - Frankfurt Airport',
  MUC: 'Munich - Munich Airport',
  HAM: 'Hamburg - Hamburg Airport',
  BER: 'Berlin - Berlin Brandenburg Airport',
  DUS: 'Dusseldorf - Dusseldorf Airport',
  CGN: 'Cologne - Cologne Bonn Airport',
  BRU: 'Brussels - Brussels Airport',
  CRL: 'Charleroi - Brussels South Charleroi Airport',
  EIN: 'Eindhoven - Eindhoven Airport',
  RTM: 'Rotterdam - Rotterdam The Hague Airport',
};

function convertDateToYYYYMMDD(dateString: string | null): string | null {
  if (!dateString) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return dateString;
  }
  const parts = dateString.split('-');
  if (parts.length === DATE_PARTS_COUNT) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateString;
}

function parseFlightNumber(raw: string): ParsedFlightNumber {
  const match = raw
    .trim()
    .toUpperCase()
    .match(/^([A-Z]{2})(\d{1,4}[A-Z]?)$/);

  if (!match) {
    throw new FlightLookupError(
      'Ongeldig vluchtnummer formaat. Gebruik formaat zoals SV216 of KL601',
      HTTP_BAD_REQUEST,
    );
  }

  return { carrierCode: match[REGEX_CARRIER_GROUP], flightNum: match[REGEX_FLIGHT_GROUP] };
}

async function fetchAmadeusToken(): Promise<string> {
  const clientId = process.env.AMADEUS_API_KEY;
  const clientSecret = process.env.AMADEUS_API_SECRET;

  if (!clientId || !clientSecret) {
    throw new FlightLookupError('Amadeus credentials not configured', HTTP_INTERNAL_SERVER_ERROR);
  }

  const response = await fetch('https://test.api.amadeus.com/v1/security/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });

  if (!response.ok) {
    throw new FlightLookupError(
      `Failed to get Amadeus token: ${response.status} ${response.statusText}`,
      HTTP_INTERNAL_SERVER_ERROR,
    );
  }

  const data = await response.json();
  return data.access_token;
}

function extractTimeFromIsoString(timeString: string): string {
  if (!timeString) {
    return 'Onbekend';
  }
  const timeMatch = timeString.match(/T(\d{2}:\d{2})/);
  return timeMatch ? timeMatch[1] : timeString.substring(TIME_START_INDEX, TIME_END_INDEX);
}

function resolveAirportName(iataCode: string | undefined): string {
  if (!iataCode) {
    return 'Onbekend';
  }
  return AIRPORT_NAMES[iataCode] ?? iataCode;
}

interface FlightLookupParams {
  rawFlightNumber: string;
  rawDate: string | null;
  direction: string;
}

async function fetchAmadeusSchedule(params: {
  carrierCode: string;
  flightNum: string;
  date: string;
  token: string;
}): Promise<Record<string, unknown>> {
  const { carrierCode, flightNum, date, token } = params;
  const apiUrl = `https://test.api.amadeus.com/v2/schedule/flights?carrierCode=${carrierCode}&flightNumber=${flightNum}&scheduledDepartureDate=${date}`;

  const response = await fetch(apiUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    throw new FlightLookupError(
      `Amadeus API request failed: ${response.status} ${response.statusText}`,
      response.status,
    );
  }

  return response.json();
}

interface FlightPoint {
  iataCode?: string;
  departure?: { timings?: Array<{ value: string }> };
  arrival?: { timings?: Array<{ value: string }> };
}

function extractFlightPointTiming(
  point: FlightPoint | undefined,
  type: 'departure' | 'arrival',
): string {
  const timings = type === 'departure' ? point?.departure?.timings : point?.arrival?.timings;
  return timings?.[0]?.value ?? '';
}

function buildFlightData(params: {
  carrierCode: string;
  flightNum: string;
  flightPoints: FlightPoint[];
  direction: string;
}): FlightData {
  const { carrierCode, flightNum, flightPoints, direction } = params;

  const departurePoint = flightPoints.find((point) => point.departure?.timings);
  const arrivalPoint = flightPoints.find((point) => point.arrival?.timings);

  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: AIRLINES[carrierCode] ?? carrierCode,
    departure_airport: resolveAirportName(departurePoint?.iataCode),
    departure_time: extractTimeFromIsoString(extractFlightPointTiming(departurePoint, 'departure')),
    arrival_airport: resolveAirportName(arrivalPoint?.iataCode),
    arrival_time: extractTimeFromIsoString(extractFlightPointTiming(arrivalPoint, 'arrival')),
    flight_type: 'direct',
    direction,
  };
}

export async function lookupFlight(params: FlightLookupParams): Promise<FlightData> {
  const date = convertDateToYYYYMMDD(params.rawDate);

  if (!params.rawFlightNumber || !date) {
    throw new FlightLookupError('Vul zowel vluchtnummer als datum in', HTTP_BAD_REQUEST);
  }

  const { carrierCode, flightNum } = parseFlightNumber(params.rawFlightNumber);
  const token = await fetchAmadeusToken();

  const data = await fetchAmadeusSchedule({
    carrierCode,
    flightNum,
    date,
    token,
  });

  const dataArray = (data as Record<string, unknown>).data as Record<string, unknown>[] | undefined;
  const flight = dataArray?.[0];

  if (!flight) {
    throw new FlightLookupError('Geen vlucht gevonden voor de opgegeven gegevens', HTTP_NOT_FOUND);
  }

  const flightPoints = (flight.flightPoints ?? []) as FlightPoint[];

  return buildFlightData({
    carrierCode,
    flightNum,
    flightPoints,
    direction: params.direction,
  });
}
