import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { flightaware } from '@/lib/services/flight/providers/flightaware';
import type { flightstats } from '@/lib/services/flight/providers/flightstats';
import type { FlightData, ProviderLookupInput } from '@/lib/services/flight/types';

const flightstatsMock = vi.fn<typeof flightstats>();
const flightawareMock = vi.fn<typeof flightaware>();

vi.mock('@/lib/services/flight/providers/flightstats', () => ({
  flightstats: flightstatsMock,
}));

vi.mock('@/lib/services/flight/providers/flightaware', () => ({
  flightaware: flightawareMock,
}));

const SV214_INPUT: ProviderLookupInput = {
  carrierCode: 'SV',
  flightNum: '214',
  date: '2026-05-19',
  direction: 'heen',
};

const SV214_FLIGHT: FlightData = {
  flight_number: 'SV214',
  airline: 'Saudia',
  departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
  departure_time: '15:55',
  arrival_airport: 'Jeddah - King Abdulaziz International Airport',
  arrival_time: '22:45',
  flight_type: 'direct',
  direction: 'heen',
};

describe('lookupAcrossProviders', () => {
  beforeEach(() => {
    flightstatsMock.mockReset();
    flightawareMock.mockReset();
  });

  it('returns the data from flightstats without calling flightaware', async () => {
    flightstatsMock.mockResolvedValue(SV214_FLIGHT);
    const { lookupAcrossProviders } = await import('@/lib/services/flight/providers/chain');

    const result = await lookupAcrossProviders(SV214_INPUT);

    expect(result).toEqual(SV214_FLIGHT);
    expect(flightawareMock).not.toHaveBeenCalled();
  });

  it('falls back to flightaware when flightstats returns null', async () => {
    flightstatsMock.mockResolvedValue(null);
    flightawareMock.mockResolvedValue(SV214_FLIGHT);
    const { lookupAcrossProviders } = await import('@/lib/services/flight/providers/chain');

    const result = await lookupAcrossProviders(SV214_INPUT);

    expect(result).toEqual(SV214_FLIGHT);
    expect(flightstatsMock).toHaveBeenCalledTimes(1);
    expect(flightawareMock).toHaveBeenCalledTimes(1);
  });

  it('throws a 404 FlightLookupError when every provider misses', async () => {
    flightstatsMock.mockResolvedValue(null);
    flightawareMock.mockResolvedValue(null);
    const { lookupAcrossProviders } = await import('@/lib/services/flight/providers/chain');

    await expect(lookupAcrossProviders(SV214_INPUT)).rejects.toMatchObject({
      name: 'FlightLookupError',
      statusCode: 404,
      message: 'Geen vlucht gevonden voor de opgegeven gegevens',
    });
  });

  it('treats a provider throwing as a miss and still surfaces a 404', async () => {
    flightstatsMock.mockRejectedValue(new Error('scrape blocked'));
    flightawareMock.mockRejectedValue(new Error('scrape blocked'));
    const { lookupAcrossProviders } = await import('@/lib/services/flight/providers/chain');

    await expect(lookupAcrossProviders(SV214_INPUT)).rejects.toMatchObject({
      name: 'FlightLookupError',
      statusCode: 404,
    });
  });
});
