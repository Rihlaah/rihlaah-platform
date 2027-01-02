import { describe, expect, it, vi } from 'vitest';

import { flight, wizard } from './wizard-fixtures';

import type { FlightData } from '@/lib/services/flight/flight-lookup-service';
import type { Airline, Airport } from '@/lib/types';

import {
  flightCardsOf,
  hasUnfetchedNumbers,
  parseFlightNumbers,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/flight-journey';
import {
  incompleteFlights,
  lookUpJourney,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/flight-lookup';

// Card #853: the flights of a journey from nothing but the date and the flight numbers.

const AMSTERDAM = { id: 'ams', city: 'Amsterdam', name: 'Schiphol', time_zone: 'Europe/Amsterdam' };
const JEDDAH = { id: 'jed', city: 'Jeddah', name: 'King Abdulaziz', time_zone: 'Asia/Riyadh' };
const references = {
  airports: [AMSTERDAM, JEDDAH] as Airport[],
  airlines: [{ id: 'sv', name: 'Saudia' }] as Airline[],
};

const SV200 = {
  airline: 'Saudia',
  departure_airport: 'Amsterdam - Schiphol',
  arrival_airport: 'Jeddah - King Abdulaziz',
  departure_time: '15:40',
  arrival_time: '23:25',
} as FlightData;
const SV1420 = {
  airline: 'Saudia',
  departure_airport: 'Jeddah - King Abdulaziz',
  arrival_airport: 'Medina - Prince Mohammad',
  departure_time: '01:40',
  arrival_time: '02:40',
} as FlightData;

const DATE = '2027-01-16';
const numbers = ['SV200', 'SV1420'];
const lookUp = vi.fn(async (number: string, _date: string) => {
  return { SV200, SV1420 }[number] ?? null;
});

describe('parseFlightNumbers', () => {
  it('reads numbers with commas, spaces and small letters', () => {
    expect(parseFlightNumbers(' sv 200, SV1420,')).toEqual(numbers);
  });
});

describe('lookUpJourney', () => {
  it('finds the airports and airline, and dates the connection on the next day', async () => {
    const { segments, notFound } = await lookUpJourney({
      numbers,
      date: DATE,
      current: [],
      references,
      lookUp,
    });

    expect(notFound).toEqual([]);
    expect(segments[0]).toMatchObject({
      flight_number: 'SV200',
      flight_date: DATE,
      departure_airport_id: 'ams',
      arrival_airport_id: 'jed',
      airline_id: 'sv',
      arrival_time_zone: 'Asia/Riyadh',
    });
    expect(segments[1]).toMatchObject({ flight_number: 'SV1420', flight_date: '2027-01-17' });
    expect(lookUp).toHaveBeenCalledWith('SV1420', '2027-01-17');
  });

  it('keeps the text of an airport that is not in the list, for the organizer to pick', async () => {
    const { segments } = await lookUpJourney({
      numbers,
      date: DATE,
      current: [],
      references,
      lookUp,
    });
    expect(segments[1]).toMatchObject({
      arrival_airport_id: '',
      arrival_airport: 'Medina - Prince Mohammad',
    });
    expect(incompleteFlights(segments)).toEqual([1]);
  });

  it('leaves an unknown number to be filled in and still finds the others', async () => {
    const { segments, notFound } = await lookUpJourney({
      numbers: ['SV200', 'XX1'],
      date: DATE,
      current: [],
      references,
      lookUp,
    });
    expect(notFound).toEqual(['XX1']);
    expect(segments[1]).toMatchObject({
      flight_number: 'XX1',
      flight_date: DATE,
      departure_airport_id: 'jed',
      departure_time: '',
    });
  });

  it('keeps a flight that was filled in by hand when the lookup fails again', async () => {
    const byHand = flight({ flight_number: 'XX1', departure_time: '09:00', arrival_time: '11:00' });
    const { segments } = await lookUpJourney({
      numbers: ['XX1'],
      date: DATE,
      current: [byHand],
      references,
      lookUp,
    });
    expect(segments).toEqual([byHand]);
  });
});

describe('flightCardsOf', () => {
  it('counts the landing days from the start of the journey and the time in between', async () => {
    const { segments } = await lookUpJourney({
      numbers,
      date: DATE,
      current: [],
      references,
      lookUp,
    });
    const [first, second] = flightCardsOf(segments, DATE);
    expect(first).toMatchObject({ arrivalDate: DATE, dayOffset: 0, layover: null });
    expect(second).toMatchObject({ arrivalDate: '2027-01-17', dayOffset: 1, layover: 135 });
  });
});

describe('hasUnfetchedNumbers', () => {
  const data = (heen: string) =>
    wizard({
      heenvlucht: [flight({ flight_number: 'SV200' })],
      flight_numbers: { heen, terug: '' },
    });

  it.each([
    ['sv200', false],
    ['SV200, SV1420', true],
    ['', true],
  ])('for "%s" is %s', (typed, expected) => {
    expect(hasUnfetchedNumbers(data(typed), 'heen')).toBe(expected);
  });
});
