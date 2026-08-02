import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { flightstats } from '@/lib/services/flight/providers/flightstats';

const SV214_DATA = {
  flightId: 123456789,
  departureAirport: {
    iata: 'AMS',
    name: 'Amsterdam Schiphol Airport',
    date: '2026-08-02T15:55:00.000',
    times: { scheduled: { time24: '15:55' } },
  },
  arrivalAirport: {
    iata: 'JED',
    name: 'Jeddah King Abdulaziz International Airport',
    date: '2026-08-02T22:45:00.000',
    times: { scheduled: { time24: '22:45' } },
  },
  ticketHeader: {
    carrier: { name: 'Saudia', fs: 'SV' },
    flightNumber: '214',
  },
};

const SV214_INPUT = {
  carrierCode: 'SV',
  flightNum: '214',
  date: '2026-08-02',
  direction: 'heen',
};

function stubFetchOk(data: unknown): ReturnType<typeof vi.fn<typeof fetch>> {
  const spy = vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify({ data }), { status: 200 }),
  );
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

describe('flightstats provider — SV214 happy path on 2026-08-02', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns mapped FlightData from the JSON response', async () => {
    stubFetchOk(SV214_DATA);

    const result = await flightstats(SV214_INPUT);

    expect(result).toEqual({
      flight_number: 'SV214',
      airline: 'Saudia',
      departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
      departure_time: '15:55',
      arrival_airport: 'Jeddah - King Abdulaziz International Airport',
      arrival_time: '22:45',
      flight_type: 'direct',
      direction: 'heen',
    });
  });

  it('builds the API URL with unpadded month and day', async () => {
    const spy = stubFetchOk(SV214_DATA);

    await flightstats(SV214_INPUT);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(
      'https://www.flightstats.com/v2/api-next/flight-tracker/SV/214/2026/8/2',
    );
  });

  it('sends a browser User-Agent and JSON accept header', async () => {
    const spy = stubFetchOk(SV214_DATA);

    await flightstats(SV214_INPUT);

    const init = spy.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers['user-agent']).toMatch(/Mozilla/);
    expect(headers.accept).toBe('application/json');
  });

  it('falls back to the response carrier name for an unknown carrier code', async () => {
    stubFetchOk({
      ...SV214_DATA,
      ticketHeader: { carrier: { name: 'Some New Airline', fs: 'ZZ' }, flightNumber: '214' },
    });

    const result = await flightstats({ ...SV214_INPUT, carrierCode: 'ZZ' });

    expect(result?.airline).toBe('Some New Airline');
  });
});

describe('flightstats provider — failure modes fall back to null', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns null when the response data is an empty object', async () => {
    stubFetchOk({});
    expect(await flightstats(SV214_INPUT)).toBeNull();
  });

  it('returns null when flightId is missing', async () => {
    const { flightId: _flightId, ...withoutFlightId } = SV214_DATA;
    stubFetchOk(withoutFlightId);
    expect(await flightstats(SV214_INPUT)).toBeNull();
  });

  it('returns null when the API responds with a non-200 status', async () => {
    stubFetchStatus(500);
    expect(await flightstats(SV214_INPUT)).toBeNull();
  });

  it('returns null when fetch itself throws (network error)', async () => {
    stubFetchThrowing();
    expect(await flightstats(SV214_INPUT)).toBeNull();
  });

  it('returns null when the departure date does not match the requested date', async () => {
    stubFetchOk({
      ...SV214_DATA,
      departureAirport: { ...SV214_DATA.departureAirport, date: '2026-08-03T15:55:00.000' },
    });
    expect(await flightstats(SV214_INPUT)).toBeNull();
  });
});
