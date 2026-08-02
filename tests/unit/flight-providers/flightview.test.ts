import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { flightview } from '@/lib/services/flight/providers/flightview';

import type { ProviderLookupInput } from '@/lib/services/flight/types';

interface FlightViewFixture {
  carrier: string;
  num: string;
  date: string;
  depCode: string;
  depCity: string;
  depAirport: string;
  depTime: string;
  arrCode: string;
  arrCity: string;
  arrAirport: string;
  arrTime: string;
  titleMain: string;
  expectedAirline: string;
  expectedDepartureAirport: string;
  expectedArrivalAirport: string;
}

const FIXTURES: FlightViewFixture[] = [
  {
    carrier: 'TK',
    num: '1958',
    date: '2026-10-15',
    depCode: 'AMS',
    depCity: 'Amsterdam',
    depAirport: 'Schiphol',
    depTime: '14:40',
    arrCode: 'IST',
    arrCity: 'Istanbul',
    arrAirport: 'Ataturk',
    arrTime: '19:05',
    titleMain: 'Turkish Airlines (TK) 1958',
    expectedAirline: 'Turkish Airlines',
    expectedDepartureAirport: 'Amsterdam - Amsterdam Airport Schiphol',
    expectedArrivalAirport: 'Istanbul - Istanbul Airport',
  },
  {
    carrier: 'SV',
    num: '6301',
    date: '2026-11-26',
    depCode: 'AMS',
    depCity: 'Amsterdam',
    depAirport: 'Schiphol',
    depTime: '14:40',
    arrCode: 'RUH',
    arrCity: 'Riyadh',
    arrAirport: 'King Khaled Intl',
    arrTime: '22:45',
    titleMain: 'Saudi Arabian Airlines (SV) 6301',
    expectedAirline: 'Saudia',
    expectedDepartureAirport: 'Amsterdam - Amsterdam Airport Schiphol',
    expectedArrivalAirport: 'Riyadh - King Khalid International Airport',
  },
  {
    carrier: 'EK',
    num: '146',
    date: '2026-12-28',
    depCode: 'AMS',
    depCity: 'Amsterdam',
    depAirport: 'Schiphol',
    depTime: '10:35',
    arrCode: 'DXB',
    arrCity: 'Dubai',
    arrAirport: 'Dubai Intl',
    arrTime: '20:20',
    titleMain: 'Emirates (EK) 146',
    expectedAirline: 'Emirates',
    expectedDepartureAirport: 'Amsterdam - Amsterdam Airport Schiphol',
    expectedArrivalAirport: 'Dubai - Dubai International Airport',
  },
  {
    carrier: 'RJ',
    num: '152',
    date: '2026-11-11',
    depCode: 'AMS',
    depCity: 'Amsterdam',
    depAirport: 'Schiphol',
    depTime: '15:20',
    arrCode: 'AMM',
    arrCity: 'Amman',
    arrAirport: 'Queen Alia Intl',
    arrTime: '22:00',
    titleMain: 'Royal Jordanian (RJ) 152',
    expectedAirline: 'Royal Jordanian',
    expectedDepartureAirport: 'Amsterdam - Amsterdam Airport Schiphol',
    expectedArrivalAirport: 'Amman - Queen Alia International Airport',
  },
  {
    carrier: 'FR',
    num: '3908',
    date: '2026-11-29',
    depCode: 'RAK',
    depCity: 'Marrakech',
    depAirport: 'Marrakech - Menara',
    depTime: '14:50',
    arrCode: 'AGP',
    arrCity: 'Malaga',
    arrAirport: 'Malaga',
    arrTime: '17:20',
    titleMain: 'Ryanair (FR) 3908',
    expectedAirline: 'Ryanair',
    expectedDepartureAirport: 'Marrakech - Marrakech - Menara',
    expectedArrivalAirport: 'Malaga - Malaga',
  },
  {
    carrier: 'MH',
    num: '721',
    date: '2026-11-24',
    depCode: 'KUL',
    depCity: 'Kuala Lumpur',
    depAirport: 'Kuala Lumpur Intl',
    depTime: '13:30',
    arrCode: 'CGK',
    arrCity: 'Jakarta',
    arrAirport: 'Soekarno-Hatta Intl',
    arrTime: '14:40',
    titleMain: 'Malaysia Airlines (MH) 721',
    expectedAirline: 'Malaysia Airlines',
    expectedDepartureAirport: 'Kuala Lumpur - Kuala Lumpur International Airport',
    expectedArrivalAirport: 'Jakarta - Soekarno-Hatta International Airport',
  },
  {
    carrier: 'A3',
    num: '635',
    date: '2026-10-29',
    depCode: 'RTM',
    depCity: 'Rotterdam',
    depAirport: 'Rotterdam - Hague',
    depTime: '17:55',
    arrCode: 'ATH',
    arrCity: 'Athens',
    arrAirport: 'Eleftherios Venizelos Intl',
    arrTime: '22:05',
    titleMain: 'Aegean Airlines (A3) 635',
    expectedAirline: 'Aegean Airlines',
    expectedDepartureAirport: 'Rotterdam - Rotterdam The Hague Airport',
    expectedArrivalAirport: 'Athens - Eleftherios Venizelos Intl',
  },
  {
    carrier: 'VY',
    num: '1333',
    date: '2026-10-16',
    depCode: 'BRU',
    depCity: 'Brussels',
    depAirport: 'Brussels National',
    depTime: '09:40',
    arrCode: 'ALC',
    arrCity: 'Alicante',
    arrAirport: 'Alicante',
    arrTime: '12:15',
    titleMain: 'Vueling (VY) 1333',
    expectedAirline: 'Vueling',
    expectedDepartureAirport: 'Brussels - Brussels Airport',
    expectedArrivalAirport: 'Alicante - Alicante',
  },
  {
    carrier: 'GK',
    num: '36',
    date: '2026-10-31',
    depCode: 'PVG',
    depCity: 'Shanghai',
    depAirport: 'Pudong',
    depTime: '02:20',
    arrCode: 'NRT',
    arrCity: 'Tokyo',
    arrAirport: 'Narita Intl',
    arrTime: '06:20',
    titleMain: 'Jetstar Japan (GK) 36',
    expectedAirline: 'Jetstar Japan',
    expectedDepartureAirport: 'Shanghai - Pudong',
    expectedArrivalAirport: 'Tokyo - Narita Intl',
  },
  {
    carrier: 'EY',
    num: '499',
    date: '2026-11-10',
    depCode: 'SIN',
    depCity: 'Singapore',
    depAirport: 'Singapore Changi Intl',
    depTime: '19:25',
    arrCode: 'AUH',
    arrCity: 'Abu Dhabi',
    arrAirport: 'Abu Dhabi Intl',
    arrTime: '23:20',
    titleMain: 'Etihad Airways (EY) 499',
    expectedAirline: 'Etihad Airways',
    expectedDepartureAirport: 'Singapore - Singapore Changi Airport',
    expectedArrivalAirport: 'Abu Dhabi - Abu Dhabi International Airport',
  },
];

function buildResponseBody(fixture: FlightViewFixture): unknown {
  return {
    flights: [],
    flight: {
      arrival: {
        arrivalDateTime: `${fixture.date}T${fixture.arrTime}:00-00:00`,
        airport: fixture.arrAirport,
        airportCity: fixture.arrCity,
        airportCode: fixture.arrCode,
        scheduledTime: `${fixture.arrTime}, placeholder`,
        terminal: '',
      },
      departure: {
        departureDateTime: `${fixture.date}T${fixture.depTime}:00.000-00:00`,
        duration: '3 hr 25 min',
        airport: fixture.depAirport,
        airportCity: fixture.depCity,
        airportCode: fixture.depCode,
        scheduledTime: `${fixture.depTime}, placeholder`,
        terminal: '',
      },
      titles: { main: fixture.titleMain, sub: null },
      aircraft: { id: 27, code: '333', name: 'Aircraft' },
      flightStatus: 'Scheduled',
      showMap: false,
      previousFlight: null,
    },
    emptyResults: false,
  };
}

function buildInput(fixture: FlightViewFixture): ProviderLookupInput {
  return {
    carrierCode: fixture.carrier,
    flightNum: fixture.num,
    date: fixture.date,
    direction: 'heen',
  };
}

function stubFetchOk(body: unknown): ReturnType<typeof vi.fn<typeof fetch>> {
  const spy = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal('fetch', spy);
  return spy;
}

function stubFetchStatus(status: number): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => new Response('{}', { status })),
  );
}

function stubFetchThrowing(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => {
      throw new Error('network down');
    }),
  );
}

describe('flightview provider — acceptance flight set', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(FIXTURES)('maps $carrier$num on $date to the expected FlightData', async (fixture) => {
    stubFetchOk(buildResponseBody(fixture));

    const result = await flightview(buildInput(fixture));

    expect(result).toEqual({
      flight_number: `${fixture.carrier}${fixture.num}`,
      airline: fixture.expectedAirline,
      departure_airport: fixture.expectedDepartureAirport,
      departure_time: fixture.depTime,
      arrival_airport: fixture.expectedArrivalAirport,
      arrival_time: fixture.arrTime,
      flight_type: 'direct',
      direction: 'heen',
    });
  });

  it('builds the request URL and required headers', async () => {
    const fixture = FIXTURES[0];
    const spy = stubFetchOk(buildResponseBody(fixture));

    await flightview(buildInput(fixture));

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(
      'https://app-api.flightview.com/api/v2/flight/TK/1958?departureDate=2026-10-15',
    );
    const init = spy.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers.origin).toBe('https://www.flightview.com');
    expect(headers.referer).toBe('https://www.flightview.com/');
    expect(headers['user-agent']).toMatch(/Mozilla/);
    expect(headers.accept).toBe('*/*');
    expect(headers['accept-language']).toBe('en-GB');
  });
});

describe('flightview provider — failure modes fall back to null', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const input = buildInput(FIXTURES[0]);

  it('returns null for the not-found body', async () => {
    stubFetchOk({ flights: [], flight: null, emptyResults: true });
    expect(await flightview(input)).toBeNull();
  });

  it('returns null on HTTP 403', async () => {
    stubFetchStatus(403);
    expect(await flightview(input)).toBeNull();
  });

  it('returns null when fetch itself throws (network error)', async () => {
    stubFetchThrowing();
    expect(await flightview(input)).toBeNull();
  });

  it('returns null when the departure date does not match the requested date', async () => {
    const body = buildResponseBody(FIXTURES[0]) as {
      flight: { departure: { departureDateTime: string } };
    };
    body.flight.departure.departureDateTime = '2026-10-16T14:40:00.000-00:00';
    stubFetchOk(body);
    expect(await flightview(input)).toBeNull();
  });
});
