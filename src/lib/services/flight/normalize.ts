import { FlightLookupError, type ParsedFlightNumber } from './types';

const HTTP_BAD_REQUEST = 400;
const TIME_START_INDEX = 11;
const TIME_END_INDEX = 16;
const HHMM_LENGTH = 5;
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

export function convertDateToYYYYMMDD(dateString: string | null): string | null {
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

export function parseFlightNumber(raw: string): ParsedFlightNumber {
  const match = raw
    .trim()
    .toUpperCase()
    .match(/^([A-Z][A-Z0-9]|[0-9][A-Z])(\d{1,4}[A-Z]?)$/);

  if (!match) {
    throw new FlightLookupError(
      'Ongeldig vluchtnummer formaat. Gebruik formaat zoals SV216 of KL601',
      HTTP_BAD_REQUEST,
    );
  }

  return {
    carrierCode: match[REGEX_CARRIER_GROUP],
    flightNum: match[REGEX_FLIGHT_GROUP],
  };
}

export function extractTimeHHMM(timeString: string | null | undefined): string {
  if (!timeString) {
    return 'Onbekend';
  }
  const timeMatch = timeString.match(/T(\d{2}:\d{2})/);
  if (timeMatch) {
    return timeMatch[1];
  }
  if (/^\d{2}:\d{2}/.test(timeString)) {
    return timeString.substring(0, HHMM_LENGTH);
  }
  return timeString.substring(TIME_START_INDEX, TIME_END_INDEX) || 'Onbekend';
}

export function resolveAirportName(iataCode: string | undefined | null): string {
  if (!iataCode) {
    return 'Onbekend';
  }
  return AIRPORT_NAMES[iataCode] ?? iataCode;
}

export function resolveAirlineName(carrierCode: string): string {
  return AIRLINES[carrierCode] ?? carrierCode;
}
