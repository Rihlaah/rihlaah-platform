import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TripCreationData } from '@/app/dashboard/organisator/reizen/nieuw/wizard-logistics';
import type { FlightSegmentData } from '@/lib/types';

import { applyLogisticsToFormData } from '@/app/dashboard/organisator/reizen/nieuw/wizard-logistics';

// Card #853: the dates and times the trip wizard fills in from the flights.

function flight(values: Partial<FlightSegmentData>): FlightSegmentData {
  return {
    flight_type: 'Direct',
    flight_number: 'SV100',
    departure_airport_id: '',
    arrival_airport_id: '',
    airline_id: '',
    departure_airport: 'AMS',
    airline: '',
    departure_time: '',
    arrival_airport: 'JED',
    arrival_time: '',
    flight_date: '',
    ...values,
  };
}

function stay(city: string, nights: number): TripCreationData['cities'][number] {
  return {
    city,
    hotel_name: `Hotel ${city}`,
    check_in_date: '',
    check_out_date: '',
    check_in_time: '',
    check_out_time: '',
    nights,
  };
}

const SAME_DAY_LANDING = flight({
  flight_date: '2027-01-11',
  departure_time: '01:00',
  arrival_time: '04:00',
});

const EARLY_RETURN = flight({ flight_date: '2027-01-20', departure_time: '01:00' });

function wizard(values: Partial<TripCreationData>): TripCreationData {
  return {
    trip_type: 'umrah',
    trip_name: 'Umrah',
    start_date: '2027-01-10',
    end_date: '2027-01-20',
    lead_guide_id: '',
    city_count: 2,
    cities: [stay('Medina', 4), stay('Mekka', 5)],
    heenvlucht: [SAME_DAY_LANDING],
    terugvlucht: [EARLY_RETURN],
    transport: [],
    transportModes: [{ mode: 'bus', busDepartureTime: '10:00' }],
    arrivalTransferTime: '',
    arrivalTransferOverride: false,
    departureTransferTime: '',
    departureTransferOverride: false,
    ...values,
  };
}

function logisticsFor(values: Partial<TripCreationData>) {
  const result = applyLogisticsToFormData(wizard(values));
  return {
    arrival: result.transport[0],
    departure: result.transport[result.transport.length - 1],
    firstStay: result.cities[0],
    lastStay: result.cities[result.cities.length - 1],
  };
}

const at = (date: string, time: string) => ({ transport_date: date, transport_time: time });

describe('arrival transfer', () => {
  it('leaves one hour after a landing on the departure day', () => {
    const { arrival, firstStay } = logisticsFor({});
    expect(arrival).toMatchObject(at('2027-01-11', '05:00'));
    expect(firstStay).toMatchObject({ check_in_date: '2027-01-11', check_in_time: '07:00' });
  });

  it('dates a flight without its own date on the trip start date', () => {
    const undated = { ...SAME_DAY_LANDING, flight_date: '' };
    const { arrival } = logisticsFor({ heenvlucht: [undated] });
    expect(arrival).toMatchObject(at('2027-01-10', '05:00'));
  });

  it('keeps an edited time later than the landing on the landing day', () => {
    const { arrival } = logisticsFor({
      arrivalTransferOverride: true,
      arrivalTransferTime: '06:00',
    });
    expect(arrival).toMatchObject(at('2027-01-11', '06:00'));
  });

  it('moves an edited time before the landing clock time to the next day', () => {
    const { arrival } = logisticsFor({
      arrivalTransferOverride: true,
      arrivalTransferTime: '03:00',
    });
    expect(arrival).toMatchObject(at('2027-01-12', '03:00'));
  });
});

const OVERNIGHT_LANDING = flight({
  flight_date: '2027-01-10',
  departure_time: '22:00',
  arrival_time: '05:00',
});

describe('arrival transfer after an overnight flight', () => {
  it('leaves on the landing date and checks in on that date', () => {
    const { arrival, firstStay } = logisticsFor({ heenvlucht: [OVERNIGHT_LANDING] });
    expect(arrival).toMatchObject(at('2027-01-11', '06:00'));
    expect(firstStay).toMatchObject({
      check_in_date: '2027-01-11',
      check_in_time: '08:00',
      check_out_date: '2027-01-15',
    });
  });

  it('counts from the trip start date for a flight without its own date', () => {
    const undated = { ...OVERNIGHT_LANDING, flight_date: '' };
    const { arrival } = logisticsFor({ heenvlucht: [undated] });
    expect(arrival).toMatchObject(at('2027-01-11', '06:00'));
  });

  it('takes the landing of the last segment', () => {
    const toStopover = flight({
      flight_date: '2027-01-10',
      departure_time: '12:00',
      arrival_time: '16:00',
    });
    const overnight = flight({
      flight_date: '2027-01-10',
      departure_time: '23:00',
      arrival_time: '02:00',
    });
    const { arrival } = logisticsFor({ heenvlucht: [toStopover, overnight] });
    expect(arrival).toMatchObject(at('2027-01-11', '03:00'));
  });

  it('follows the airport time zones where the clock times would mislead', () => {
    const fromFarWest = flight({
      flight_date: '2027-01-10',
      departure_time: '10:00',
      departure_time_zone: 'America/Los_Angeles',
      arrival_time: '18:00',
      arrival_time_zone: 'Asia/Riyadh',
    });
    const { arrival } = logisticsFor({ heenvlucht: [fromFarWest] });
    expect(arrival).toMatchObject(at('2027-01-11', '19:00'));
  });

  it.each([
    ['07:00', '2027-01-11'],
    ['04:00', '2027-01-12'],
  ])('dates an edited time of %s from the real landing', (time, date) => {
    const { arrival } = logisticsFor({
      heenvlucht: [OVERNIGHT_LANDING],
      arrivalTransferOverride: true,
      arrivalTransferTime: time,
    });
    expect(arrival).toMatchObject(at(date, time));
  });
});

describe('automatic departure transfer', () => {
  it('leaves seven hours before the return flight, also on the day before', () => {
    const { departure, lastStay } = logisticsFor({});
    expect(departure).toMatchObject(at('2027-01-19', '18:00'));
    expect(lastStay).toMatchObject({ check_out_date: '2027-01-19', check_out_time: '18:00' });
  });

  it('dates a flight without its own date on the trip end date', () => {
    const undated = flight({ departure_time: '15:00' });
    const { departure } = logisticsFor({ terugvlucht: [undated] });
    expect(departure).toMatchObject(at('2027-01-20', '08:00'));
  });
});

const edited = (time: string) => ({
  departureTransferOverride: true,
  departureTransferTime: time,
});

describe('edited departure transfer', () => {
  it('leaves on the day before when the flight day would be too late', () => {
    const { departure, lastStay } = logisticsFor(edited('17:30'));
    expect(departure).toMatchObject(at('2027-01-19', '17:30'));
    expect(lastStay).toMatchObject({ check_out_date: '2027-01-19', check_out_time: '17:30' });
  });

  it('stays on the flight day for a time earlier than the departure', () => {
    const evening = flight({ flight_date: '2027-01-20', departure_time: '18:00' });
    const { departure } = logisticsFor({ terugvlucht: [evening], ...edited('09:00') });
    expect(departure).toMatchObject(at('2027-01-20', '09:00'));
  });

  it('takes the day before for the departure time itself', () => {
    const { departure } = logisticsFor(edited('01:00'));
    expect(departure).toMatchObject(at('2027-01-19', '01:00'));
  });

  it('counts back from the trip end date for a flight without its own date', () => {
    const undated = { ...EARLY_RETURN, flight_date: '' };
    const { departure } = logisticsFor({ terugvlucht: [undated], ...edited('17:30') });
    expect(departure).toMatchObject(at('2027-01-19', '17:30'));
  });

  it('goes back one calendar day across the end of summer time', () => {
    const afterClockChange = { ...EARLY_RETURN, flight_date: '2027-11-01' };
    const { departure } = logisticsFor({ terugvlucht: [afterClockChange], ...edited('17:30') });
    expect(departure).toMatchObject(at('2027-10-31', '17:30'));
  });
});

// The wizard runs in the organizer's browser, whose clock changes; the flight times do not.
describe('dates and times across the spring clock change', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('checks out two calendar days after checking in on 27 March', () => {
    vi.stubEnv('TZ', 'Europe/Amsterdam');
    const landing = flight({
      flight_date: '2027-03-27',
      departure_time: '08:00',
      arrival_time: '13:00',
    });
    const { firstStay } = logisticsFor({
      start_date: '2027-03-27',
      end_date: '2027-04-03',
      cities: [stay('Medina', 2), stay('Mekka', 5)],
      heenvlucht: [landing],
      terugvlucht: [flight({ flight_date: '2027-04-03', departure_time: '18:00' })],
    });
    expect(firstStay).toMatchObject({
      check_in_date: '2027-03-27',
      check_out_date: '2027-03-29',
    });
  });

  it('picks up seven hours before a flight on the night the clock changes', () => {
    vi.stubEnv('TZ', 'Europe/Amsterdam');
    const morning = flight({ flight_date: '2027-03-28', departure_time: '09:00' });
    const { departure } = logisticsFor({ terugvlucht: [morning] });
    expect(departure).toMatchObject(at('2027-03-28', '02:00'));
  });
});
