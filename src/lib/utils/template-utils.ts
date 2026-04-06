import { calculateDaysAndNights, calculateNights, formatDateDutch } from './date-utils';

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
  check_out_date?: string;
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
  return airportName.split(' ')[0].substring(0, 3).toUpperCase();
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

function formatSegmentDetails(segment: FlightSegment): string {
  const depCode = extractAirportCode(segment.departure_airport || '');
  const arrCode = extractAirportCode(segment.arrival_airport || '');
  const route =
    depCode && arrCode
      ? `${depCode}-${arrCode}`
      : `${segment.departure_airport || ''} → ${segment.arrival_airport || ''}`;
  const times =
    segment.departure_time && segment.arrival_time
      ? `${segment.departure_time}-${segment.arrival_time}`
      : segment.departure_time || '';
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
    return sum + calculateNights(acc.check_in_date, acc.check_out_date);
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

function resolveFlightPlaceholders(
  resolved: string,
  segments: FlightSegment[],
  prefix: string,
): string {
  let result = resolved;
  const first = segments[0] || null;
  const last = segments[segments.length - 1] || null;
  const airlines = getUniqueAirlines(segments);

  result = result.replace(new RegExp(`\\{\\{vlucht_${prefix}\\}\\}`, 'g'), airlines);
  result = result.replace(
    new RegExp(`\\{\\{vlucht_${prefix}_vertrek_luchthaven\\}\\}`, 'g'),
    getValue(first?.departure_airport),
  );
  result = result.replace(
    new RegExp(`\\{\\{vlucht_${prefix}_aankomst_luchthaven\\}\\}`, 'g'),
    getValue(last?.arrival_airport),
  );
  result = result.replace(
    new RegExp(`\\{\\{vlucht_${prefix}_vertrektijd\\}\\}`, 'g'),
    getValue(first?.departure_time)?.slice(0, 5) || '',
  );
  result = result.replace(
    new RegExp(`\\{\\{vlucht_${prefix}_aankomsttijd\\}\\}`, 'g'),
    getValue(last?.arrival_time)?.slice(0, 5) || '',
  );
  result = result.replace(new RegExp(`\\{\\{vlucht_${prefix}_airline\\}\\}`, 'g'), airlines);
  result = result.replace(
    new RegExp(`\\{\\{vlucht_${prefix}_route\\}\\}`, 'g'),
    generateRouteString(segments),
  );
  result = result.replace(
    new RegExp(`\\{\\{vlucht_${prefix}_volledig\\}\\}`, 'g'),
    generateFullFlightDetails(segments),
  );

  return result;
}

export function resolveTripTemplate(
  template: string,
  trip: object,
  accommodations: Accommodation[] = [],
  flights: FlightSegment[] = [],
  extras: ExtraItem[] = [],
): string {
  if (!template || typeof template !== 'string') {
    return '';
  }

  const tripData = trip as Record<string, unknown>;
  const data: TemplateData = { template, trip: tripData, accommodations, flights, extras };
  let resolved = data.template;

  resolved = resolved.replace(/\{\{reisnaam\}\}/g, getValue(tripData.reisnaam));
  resolved = resolved.replace(
    /\{\{startdatum\}\}/g,
    formatDateDutch(tripData.startdatum as string),
  );
  resolved = resolved.replace(/\{\{einddatum\}\}/g, formatDateDutch(tripData.einddatum as string));

  const { dagen, nachten } = calculateDaysAndNights(
    tripData.startdatum as string,
    tripData.einddatum as string,
  );
  resolved = resolved.replace(/\{\{dagen\}\}/g, dagen);
  resolved = resolved.replace(/\{\{nachten\}\}/g, nachten);

  const heenSegments = getFlightsByType(flights, ['heen', 'heenreis']);
  const terugSegments = getFlightsByType(flights, ['terug', 'terugreis']);
  resolved = resolveFlightPlaceholders(resolved, heenSegments, 'heen');
  resolved = resolveFlightPlaceholders(resolved, terugSegments, 'terug');

  const mekkaAcc = findAccommodationByCity(accommodations, ['mekka', 'makkah']);
  const medinaAcc = findAccommodationByCity(accommodations, ['madinah', 'medina']);
  resolved = resolved.replace(/\{\{hotel_mekka\}\}/g, getValue(mekkaAcc?.hotel_name));
  resolved = resolved.replace(/\{\{hotel_medina\}\}/g, getValue(medinaAcc?.hotel_name));

  resolved = resolved.replace(
    /\{\{nachten_mekka\}\}/g,
    String(calculateNightsByCity(accommodations, ['mekka', 'makkah'])),
  );
  resolved = resolved.replace(
    /\{\{nachten_medina\}\}/g,
    String(calculateNightsByCity(accommodations, ['madinah', 'medina'])),
  );

  const paspoortExtra = searchExtrasArray(extras, 'paspoort');
  resolved = resolved.replace(/\{\{prijs_extra_paspoort\}\}/g, extractExtraPrice(paspoortExtra));

  return resolved;
}
