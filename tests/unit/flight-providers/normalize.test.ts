import { describe, expect, it } from 'vitest';

import { parseFlightNumber } from '@/lib/services/flight/normalize';

describe('parseFlightNumber', () => {
  it('parses a classic two-letter IATA carrier code', () => {
    expect(parseFlightNumber('SV216')).toEqual({ carrierCode: 'SV', flightNum: '216' });
  });

  it('parses an alphanumeric carrier code (letter + digit)', () => {
    expect(parseFlightNumber('A3635')).toEqual({ carrierCode: 'A3', flightNum: '635' });
  });

  it('uppercases a lowercase alphanumeric carrier code', () => {
    expect(parseFlightNumber('a3635')).toEqual({ carrierCode: 'A3', flightNum: '635' });
  });

  it('parses an alphanumeric carrier code (letter, letter)', () => {
    expect(parseFlightNumber('GK36')).toEqual({ carrierCode: 'GK', flightNum: '36' });
  });

  it('parses an alphanumeric carrier code (digit + letter)', () => {
    expect(parseFlightNumber('9W123')).toEqual({ carrierCode: '9W', flightNum: '123' });
  });

  it('throws for a pure-digit input', () => {
    expect(() => parseFlightNumber('1234')).toThrow();
  });

  it('splits a leading single letter plus digits as an alphanumeric carrier code', () => {
    // The alphanumeric-carrier regex cannot distinguish a single-letter carrier from a
    // 2-char alphanumeric one when at least 2 digits remain, so 'A123' parses as A1/23
    // rather than being rejected.
    expect(parseFlightNumber('A123')).toEqual({ carrierCode: 'A1', flightNum: '23' });
  });

  it('throws when too few digits remain to form a flight number', () => {
    expect(() => parseFlightNumber('A1')).toThrow();
  });
});
