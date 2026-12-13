import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { flightaware } from '@/lib/services/flight/providers/flightaware';

const SV214_BOOTSTRAP = {
  flights: {
    'SVA214-1778998620-airline-1562p:0': {
      activityLog: {
        flights: [
          {
            origin: {
              iata: 'AMS',
              altIdent: 'AMS',
              friendlyName: 'Amsterdam Schiphol',
              TZ: ':Europe/Amsterdam',
            },
            destination: {
              iata: 'JED',
              altIdent: 'JED',
              friendlyName: "King Abdulaziz Int'l",
              TZ: ':Asia/Riyadh',
            },
            gateDepartureTimes: { scheduled: 1779198900, estimated: null, actual: null },
            gateArrivalTimes: { scheduled: 1779219900, estimated: null, actual: null },
            takeoffTimes: { scheduled: 1779199500 },
            landingTimes: { scheduled: 1779219300 },
          },
        ],
      },
    },
  },
};

const SV214_INPUT = {
  carrierCode: 'SV',
  flightNum: '214',
  date: '2026-05-19',
  direction: 'heen',
};

const WRONG_DATE_FLIGHT = {
  origin: {
    iata: 'AMS',
    altIdent: 'AMS',
    friendlyName: 'Amsterdam Schiphol',
    TZ: ':Europe/Amsterdam',
  },
  destination: {
    iata: 'JED',
    altIdent: 'JED',
    friendlyName: "King Abdulaziz Int'l",
    TZ: ':Asia/Riyadh',
  },
  // 2026-05-18 15:55 Europe/Amsterdam — one day before the requested date.
  gateDepartureTimes: { scheduled: 1779112500, estimated: null, actual: null },
  gateArrivalTimes: { scheduled: 1779133500, estimated: null, actual: null },
  takeoffTimes: { scheduled: 1779113100 },
  landingTimes: { scheduled: 1779132900 },
};

const MULTI_DATE_BOOTSTRAP = {
  flights: {
    'SVA214-1778998620-airline-1562p:0': {
      activityLog: {
        flights: [
          WRONG_DATE_FLIGHT,
          SV214_BOOTSTRAP.flights['SVA214-1778998620-airline-1562p:0'].activityLog.flights[0],
        ],
      },
    },
  },
};

function buildHtml(bootstrap: unknown): string {
  return `<!DOCTYPE html><html><body><script>
    var trackpollBootstrap = ${JSON.stringify(bootstrap)};
  </script></body></html>`;
}

function stubFetchOk(body: string): ReturnType<typeof vi.fn<typeof fetch>> {
  const spy = vi.fn<typeof fetch>(async () => new Response(body, { status: 200 }));
  vi.stubGlobal('fetch', spy);
  return spy;
}

function stubFetchStatus(status: number): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => new Response('', { status })),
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

describe('flightaware provider — SV214 happy path on 2026-05-19', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns mapped FlightData from the embedded trackpollBootstrap JSON', async () => {
    stubFetchOk(buildHtml(SV214_BOOTSTRAP));

    const result = await flightaware(SV214_INPUT);

    expect(result).toEqual({
      flight_number: 'SV214',
      airline: 'Saudia',
      departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
      departure_time: '15:55',
      arrival_airport: 'Jeddah - King Abdulaziz International Airport',
      arrival_time: '22:45',
      // Card #681: the airport zones FlightAware already reports are kept.
      departure_time_zone: 'Europe/Amsterdam',
      arrival_time_zone: 'Asia/Riyadh',
      flight_type: 'direct',
      direction: 'heen',
    });
  });

  it('builds the history URL with the date stripped of dashes', async () => {
    const spy = stubFetchOk(buildHtml(SV214_BOOTSTRAP));

    await flightaware(SV214_INPUT);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(
      'https://www.flightaware.com/live/flight/SV214/history/20260519',
    );
  });

  it('sends a browser User-Agent header', async () => {
    const spy = stubFetchOk(buildHtml(SV214_BOOTSTRAP));

    await flightaware(SV214_INPUT);

    const init = spy.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers['user-agent']).toMatch(/Mozilla/);
  });

  it('picks the activity log entry matching the requested date, ignoring other dates', async () => {
    stubFetchOk(buildHtml(MULTI_DATE_BOOTSTRAP));

    const result = await flightaware(SV214_INPUT);

    expect(result).toEqual({
      flight_number: 'SV214',
      airline: 'Saudia',
      departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
      departure_time: '15:55',
      arrival_airport: 'Jeddah - King Abdulaziz International Airport',
      arrival_time: '22:45',
      // Card #681: the airport zones FlightAware already reports are kept.
      departure_time_zone: 'Europe/Amsterdam',
      arrival_time_zone: 'Asia/Riyadh',
      flight_type: 'direct',
      direction: 'heen',
    });
  });
});

describe('flightaware provider — failure modes fall back to null', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns null when FlightAware responds with a non-200 status', async () => {
    stubFetchStatus(500);
    expect(await flightaware(SV214_INPUT)).toBeNull();
  });

  it('returns null when the response HTML has no trackpollBootstrap block', async () => {
    stubFetchOk('<html><body>nothing useful here</body></html>');
    expect(await flightaware(SV214_INPUT)).toBeNull();
  });

  it('returns null when the activityLog has no flights for the requested date', async () => {
    const empty = { flights: { 'SVA214-x': { activityLog: { flights: [] } } } };
    stubFetchOk(buildHtml(empty));
    expect(await flightaware(SV214_INPUT)).toBeNull();
  });

  it('returns null when origin or destination IATA is missing', async () => {
    const missing = {
      flights: {
        'SVA214-x': {
          activityLog: {
            flights: [
              {
                origin: { TZ: ':Europe/Amsterdam' },
                destination: { TZ: ':Asia/Riyadh' },
                gateDepartureTimes: { scheduled: 1779198900 },
                gateArrivalTimes: { scheduled: 1779219900 },
              },
            ],
          },
        },
      },
    };
    stubFetchOk(buildHtml(missing));
    expect(await flightaware(SV214_INPUT)).toBeNull();
  });

  it('returns null when fetch itself throws (network error)', async () => {
    stubFetchThrowing();
    expect(await flightaware(SV214_INPUT)).toBeNull();
  });

  it('returns null when no activity log entry matches the requested date', async () => {
    const onlyWrongDate = {
      flights: {
        'SVA214-1778998620-airline-1562p:0': {
          activityLog: { flights: [WRONG_DATE_FLIGHT] },
        },
      },
    };
    stubFetchOk(buildHtml(onlyWrongDate));
    expect(await flightaware(SV214_INPUT)).toBeNull();
  });
});

describe('flightaware provider zones (card #681)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('leaves out a zone the server would refuse', async () => {
    const [flightKey, entry] = Object.entries(SV214_BOOTSTRAP.flights)[0];
    const flight = entry.activityLog.flights[0];
    const bootstrap = {
      flights: {
        [flightKey]: {
          activityLog: {
            flights: [{ ...flight, destination: { ...flight.destination, TZ: ':Etc/GMT-3' } }],
          },
        },
      },
    };
    stubFetchOk(buildHtml(bootstrap));

    const result = await flightaware(SV214_INPUT);

    expect(result).toMatchObject({ departure_time_zone: 'Europe/Amsterdam' });
    expect(result).not.toHaveProperty('arrival_time_zone');
  });
});
