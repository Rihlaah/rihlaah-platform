import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { flightaware } from '@/lib/services/flight/providers/flightaware';
import type { FlightData, ProviderLookupInput } from '@/lib/services/flight/types';

const flightawareMock = vi.fn<typeof flightaware>();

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
    flightawareMock.mockReset();
  });

  it('returns the data from the first provider that finds a match', async () => {
    flightawareMock.mockResolvedValue(SV214_FLIGHT);
    const { lookupAcrossProviders } = await import('@/lib/services/flight/providers/chain');

    const result = await lookupAcrossProviders(SV214_INPUT);

    expect(result).toEqual(SV214_FLIGHT);
  });

  it('throws a 404 FlightLookupError when every provider misses', async () => {
    flightawareMock.mockResolvedValue(null);
    const { lookupAcrossProviders } = await import('@/lib/services/flight/providers/chain');

    await expect(lookupAcrossProviders(SV214_INPUT)).rejects.toMatchObject({
      name: 'FlightLookupError',
      statusCode: 404,
    });
  });

  it('treats a provider throwing as a miss and still surfaces a 404', async () => {
    flightawareMock.mockRejectedValue(new Error('scrape blocked'));
    const { lookupAcrossProviders } = await import('@/lib/services/flight/providers/chain');

    await expect(lookupAcrossProviders(SV214_INPUT)).rejects.toMatchObject({
      name: 'FlightLookupError',
      statusCode: 404,
    });
  });
});
