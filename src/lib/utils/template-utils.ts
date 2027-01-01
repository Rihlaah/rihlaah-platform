import { calculateDaysAndNights, calculateNights, formatDateDutch } from './date-utils';
import { hotelNightStart } from './hotel-night';
import { standardHotels } from './upgrade-hotels';

interface FlightSegment {
  flight_type?: string;
  leg_order?: number;
  airline?: string;
  flight_number?: string;
  departure_airport?: string;
  arrival_airport?: string;
  departure_time?: string;
  arrival_time?: string;
}

interface Accommodation {
  city?: string;
  hotel_name?: string;
  check_in_date?: string;
  first_night_date?: string | null;
  check_out_date?: string;
  upgrade_of_id?: string | null;
}

interface ExtraItem {
  name?: string;
  Name?: string;
  naam?: string;
  unit_price?: number | string;
  price_per_person?: number | string;
  price?: number | string;
  prijs?: number | string;
}

interface TemplateData {
  template: string;
  trip: Record<string, unknown>;
  accommodations: Accommodation[];
  flights: FlightSegment[];
  extras: ExtraItem[];
}

function getValue(value: unknown, fallback: string = ''): string {
  if (value === null || value === undefined) {
    return fallback;
  }
  return String(value);
}

function getFlightsByType(flights: FlightSegment[], possibleTypes: string[]): FlightSegment[] {
  if (!flights.length || !possibleTypes.length) {
    return [];
  }

  const matching = flights.filter((flight) => {
    if (!flight.flight_type) {
      return false;
    }
    const flightType = String(flight.flight_type).toLowerCase().trim();
    return possibleTypes.some((type) => flightType === type.toLowerCase().trim());
  });

  return matching.sort(
    (segmentA, segmentB) => (segmentA.leg_order || 1) - (segmentB.leg_order || 1),
  );
}

function extractAirportCode(airportName: string): string {
  if (!airportName) {
    return '';
  }
  const match = airportName.match(/\b([A-Z]{3})\b/);
  if (match) {
    return match[1];
  }
  const IATA_CODE_LENGTH = 3;
  return airportName.split(' ')[0].substring(0, IATA_CODE_LENGTH).toUpperCase();
}

function generateRouteString(segments: FlightSegment[]): string {
  if (!segments.length) {
    return '';
  }
  if (segments.length === 1) {
    return `${segments[0].departure_airport || ''} → ${segments[0].arrival_airport || ''}`;
  }
  const airports = [
    segments[0].departure_airport || '',
    ...segments.map((seg) => seg.arrival_airport || ''),
  ].filter(Boolean);
  return airports.join(' → ');
}

function formatSegmentRoute(segment: FlightSegment): string {
  const depCode = extractAirportCode(segment.departure_airport || '');
  const arrCode = extractAirportCode(segment.arrival_airport || '');
  if (depCode && arrCode) {
    return `${depCode}-${arrCode}`;
  }
  return `${segment.departure_airport || ''} → ${segment.arrival_airport || ''}`;
}

function formatSegmentTimes(segment: FlightSegment): string {
  if (segment.departure_time && segment.arrival_time) {
    return `${segment.departure_time}-${segment.arrival_time}`;
  }
  return segment.departure_time || '';
}

function formatSegmentDetails(segment: FlightSegment): string {
  const route = formatSegmentRoute(segment);
  const times = formatSegmentTimes(segment);
  return `${segment.flight_number || 'N/A'} (${route}) ${times}`;
}

function generateFullFlightDetails(segments: FlightSegment[]): string {
  if (!segments.length) {
    return '';
  }
  return segments.map(formatSegmentDetails).join(', ');
}

function findAccommodationByCity(
  accommodations: Accommodation[],
  cityNames: string[],
): Accommodation | null {
  if (!accommodations.length) {
    return null;
  }
  return (
    accommodations.find((acc) => {
      if (!acc.city) {
        return false;
      }
      const city = String(acc.city).toLowerCase().trim();
      return cityNames.some((name) => city.includes(name.toLowerCase().trim()));
    }) || null
  );
}

function calculateNightsByCity(accommodations: Accommodation[], cityNames: string[]): number {
  const cityAccommodations = accommodations.filter((acc) => {
    if (!acc.city) {
      return false;
    }
    const city = String(acc.city).toLowerCase().trim();
    return cityNames.some((name) => city.includes(name.toLowerCase().trim()));
  });

  return cityAccommodations.reduce((sum, acc) => {
    return sum + calculateNights(hotelNightStart(acc) ?? undefined, acc.check_out_date);
  }, 0);
}

function formatPrice(price: number | string | undefined | null): string {
  if (price === null || price === undefined) {
    return '€ 0,00';
  }
  try {
    const numPrice = typeof price === 'string' ? parseFloat(price) : price;
    if (isNaN(numPrice)) {
      return '€ 0,00';
    }
    return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(numPrice);
  } catch {
    return '€ 0,00';
  }
}

function searchExtrasArray(extras: ExtraItem[], searchTerm: string): ExtraItem | null {
  if (!extras.length) {
    return null;
  }
  const termLower = searchTerm.toLowerCase().trim();
  return (
    extras.find((extra) => {
      const name = extra.name || extra.Name || extra.naam || '';
      return String(name).toLowerCase().trim().includes(termLower);
    }) || null
  );
}

function extractExtraPrice(extra: ExtraItem | null): string {
  if (!extra) {
    return '€ 0,00';
  }
  const price = extra.price_per_person ?? extra.unit_price ?? extra.price ?? extra.prijs ?? null;
  return price !== null ? formatPrice(price) : '€ 0,00';
}

function getUniqueAirlines(segments: FlightSegment[]): string {
  const airlines = [...new Set(segments.map((fl) => fl.airline).filter(Boolean))];
  return airlines.join(' & ');
}

const TIME_DISPLAY_LENGTH = 5;

function formatTimeValue(timeString: string | undefined): string {
  const raw = getValue(timeString);
  return raw ? raw.slice(0, TIME_DISPLAY_LENGTH) : '';
}

function buildFlightReplacements(
  segments: FlightSegment[],
  prefix: string,
): Record<string, string> {
  const first = segments[0] || null;
  const last = segments[segments.length - 1] || null;
  const airlines = getUniqueAirlines(segments);

  return {
    [`vlucht_${prefix}`]: airlines,
    [`vlucht_${prefix}_vertrek_luchthaven`]: getValue(first?.departure_airport),
    [`vlucht_${prefix}_aankomst_luchthaven`]: getValue(last?.arrival_airport),
    [`vlucht_${prefix}_vertrektijd`]: formatTimeValue(first?.departure_time),
    [`vlucht_${prefix}_aankomsttijd`]: formatTimeValue(last?.arrival_time),
    [`vlucht_${prefix}_airline`]: airlines,
    [`vlucht_${prefix}_route`]: generateRouteString(segments),
    [`vlucht_${prefix}_volledig`]: generateFullFlightDetails(segments),
  };
}

function resolveFlightPlaceholders(
  resolved: string,
  segments: FlightSegment[],
  prefix: string,
): string {
  const replacements = buildFlightReplacements(segments, prefix);
  let result = resolved;
  for (const [key, value] of Object.entries(replacements)) {
    result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
  }
  return result;
}

interface ResolveTripTemplateParams {
  template: string;
  trip: object;
  accommodations?: Accommodation[];
  flights?: FlightSegment[];
  extras?: ExtraItem[];
}

export function resolveTripTemplate(params: ResolveTripTemplateParams): string {
  const { template, trip, accommodations = [], flights = [], extras = [] } = params;

  if (!template || typeof template !== 'string') {
    return '';
  }

  const tripData = trip as Record<string, unknown>;
  const data: TemplateData = { template, trip: tripData, accommodations, flights, extras };
  let resolved = data.template;

  const tripNameValue = getValue(tripData.trip_name);
  const startDateValue = formatDateDutch(tripData.start_date as string);
  const endDateValue = formatDateDutch(tripData.end_date as string);

  resolved = resolved.replace(/\{\{reisnaam\}\}/g, tripNameValue);
  resolved = resolved.replace(/\{\{startdatum\}\}/g, startDateValue);
  resolved = resolved.replace(/\{\{einddatum\}\}/g, endDateValue);
  resolved = resolved.replace(/\{\{trip_name\}\}/g, tripNameValue);
  resolved = resolved.replace(/\{\{start_date\}\}/g, startDateValue);
  resolved = resolved.replace(/\{\{end_date\}\}/g, endDateValue);

  const { dagen, nachten } = calculateDaysAndNights(
    tripData.start_date as string,
    tripData.end_date as string,
  );
  resolved = resolved.replace(/\{\{dagen\}\}/g, dagen);
  resolved = resolved.replace(/\{\{nachten\}\}/g, nachten);

  const heenSegments = getFlightsByType(flights, ['heen', 'heenreis']);
  const terugSegments = getFlightsByType(flights, ['terug', 'terugreis']);
  resolved = resolveFlightPlaceholders(resolved, heenSegments, 'heen');
  resolved = resolveFlightPlaceholders(resolved, terugSegments, 'terug');

  // Card #801: an upgrade hotel is the same stay, so only the standard hotel names and counts it.
  const stays = standardHotels(accommodations);
  const mekkaAcc = findAccommodationByCity(stays, ['mekka', 'makkah']);
  const medinaAcc = findAccommodationByCity(stays, ['madinah', 'medina']);
  resolved = resolved.replace(/\{\{hotel_mekka\}\}/g, getValue(mekkaAcc?.hotel_name));
  resolved = resolved.replace(/\{\{hotel_medina\}\}/g, getValue(medinaAcc?.hotel_name));

  resolved = resolved.replace(
    /\{\{nachten_mekka\}\}/g,
    String(calculateNightsByCity(stays, ['mekka', 'makkah'])),
  );
  resolved = resolved.replace(
    /\{\{nachten_medina\}\}/g,
    String(calculateNightsByCity(stays, ['madinah', 'medina'])),
  );

  const paspoortExtra = searchExtrasArray(extras, 'paspoort');
  resolved = resolved.replace(/\{\{prijs_extra_paspoort\}\}/g, extractExtraPrice(paspoortExtra));

  return resolved;
}
