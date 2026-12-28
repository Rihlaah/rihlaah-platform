import { describe, expect, it } from 'vitest';

import {
  flightZonePayload,
  zonePatchForAirport,
  zonePatchFromLookup,
} from '@/lib/utils/flight-zones';

const AMSTERDAM = 'Europe/Amsterdam';
const RIYADH = 'Asia/Riyadh';

describe('zonePatchForAirport', () => {
  it('takes the zone of the picked airport for that end', () => {
    expect(zonePatchForAirport('departure', { time_zone: AMSTERDAM })).toEqual({
      departure_time_zone: AMSTERDAM,
    });
    expect(zonePatchForAirport('arrival', { time_zone: RIYADH })).toEqual({
      arrival_time_zone: RIYADH,
    });
  });

  it('clears the zone when the airport has none, so the old airport zone does not stay', () => {
    expect(zonePatchForAirport('arrival', { time_zone: null })).toEqual({
      arrival_time_zone: null,
    });
    expect(zonePatchForAirport('departure', undefined)).toEqual({ departure_time_zone: null });
  });

  it('ignores a zone the server would refuse', () => {
    expect(zonePatchForAirport('departure', { time_zone: 'Etc/GMT-3' })).toEqual({
      departure_time_zone: null,
    });
  });
});

describe('flightZonePayload', () => {
  it('sends the chosen zones', () => {
    expect(
      flightZonePayload({ departure_time_zone: AMSTERDAM, arrival_time_zone: RIYADH }),
    ).toEqual({ departure_time_zone: AMSTERDAM, arrival_time_zone: RIYADH });
  });

  it('leaves out an unknown zone so the server fills it from the airport', () => {
    expect(flightZonePayload({ departure_time_zone: '', arrival_time_zone: null })).toEqual({});
    expect(flightZonePayload({})).toEqual({});
  });

  it('leaves out a zone the server would refuse', () => {
    expect(flightZonePayload({ departure_time_zone: 'GMT+3' })).toEqual({});
  });
});

describe('zonePatchFromLookup', () => {
  it('keeps the zones the lookup reported', () => {
    expect(
      zonePatchFromLookup({
        lookup: { departure_time_zone: AMSTERDAM, arrival_time_zone: RIYADH },
        departureAirport: { time_zone: null },
        arrivalAirport: { time_zone: null },
      }),
    ).toEqual({ departure_time_zone: AMSTERDAM, arrival_time_zone: RIYADH });
  });

  it('falls back to the matched airport when the lookup has no zone', () => {
    expect(
      zonePatchFromLookup({
        lookup: {},
        departureAirport: { time_zone: AMSTERDAM },
        arrivalAirport: { time_zone: RIYADH },
      }),
    ).toEqual({ departure_time_zone: AMSTERDAM, arrival_time_zone: RIYADH });
  });

  it('is empty (null) when neither the lookup nor the airport knows a zone', () => {
    expect(
      zonePatchFromLookup({ lookup: {}, departureAirport: undefined, arrivalAirport: undefined }),
    ).toEqual({ departure_time_zone: null, arrival_time_zone: null });
  });
});
