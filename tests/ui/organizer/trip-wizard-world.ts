// The reference data, flights and trip of the design of card #853, for the wizard's UI tests.

import type { Accommodation, Airline, Airport, City, TripWithDetails } from '@/lib/types';

export const AIRPORTS = [
  { id: 'ams', city: 'Amsterdam', name: 'Schiphol', time_zone: 'Europe/Amsterdam' },
  { id: 'jed', city: 'Jeddah', name: 'King Abdulaziz', time_zone: 'Asia/Riyadh' },
  { id: 'med', city: 'Medina', name: 'Prince Mohammad', time_zone: 'Asia/Riyadh' },
] as Airport[];
export const AIRLINES = [{ id: 'sv', name: 'Saudia' }] as Airline[];
export const CITIES = [
  { id: 'medina', name: 'Medina' },
  { id: 'mekka', name: 'Mekka' },
] as City[];
export const HOTELS = [
  { id: 'h1', city_id: 'medina', name: 'Jayden Hotel' },
  { id: 'h2', city_id: 'medina', name: 'Anwar Al Madinah' },
  { id: 'h3', city_id: 'mekka', name: 'Address Jabal Omar' },
  { id: 'h4', city_id: 'mekka', name: 'Voco Makkah' },
] as Accommodation[];

const flightData = (departure: string, arrival: string, times: [string, string]) => ({
  airline: 'Saudia',
  departure_airport: departure,
  arrival_airport: arrival,
  departure_time: times[0],
  arrival_time: times[1],
});
const AMSTERDAM = 'Amsterdam - Schiphol';
const JEDDAH = 'Jeddah - King Abdulaziz';
const MEDINA = 'Medina - Prince Mohammad';

export const KNOWN_FLIGHTS: Record<string, ReturnType<typeof flightData>> = {
  SV200: flightData(AMSTERDAM, JEDDAH, ['15:40', '23:25']),
  SV1420: flightData(JEDDAH, MEDINA, ['01:40', '02:40']),
  SV215: flightData(JEDDAH, AMSTERDAM, ['08:00', '12:25']),
};

const savedFlight = (number: string, values: Record<string, unknown>) => ({
  ...KNOWN_FLIGHTS[number],
  flight_number: number,
  airline_id: 'sv',
  connection_type: 'direct',
  ...values,
});

/** Last month's trip with these flights, as the database returns it. */
export const EARLIER_TRIP = {
  id: 'trip-old',
  trip_name: '5 t/m 13 december (Saudia)',
  type: 'umrah',
  start_date: '2098-12-05',
  end_date: '2098-12-13',
  room_count_mode: 'from_bookings',
  flights: [
    savedFlight('SV200', {
      flight_type: 'heen',
      leg_order: 1,
      departure_date: '2098-12-05',
      departure_airport_id: 'ams',
      arrival_airport_id: 'jed',
    }),
    savedFlight('SV1420', {
      flight_type: 'heen',
      leg_order: 2,
      departure_date: '2098-12-06',
      departure_airport_id: 'jed',
      arrival_airport_id: 'med',
    }),
    savedFlight('SV215', {
      flight_type: 'terug',
      leg_order: 1,
      departure_date: '2098-12-13',
      departure_airport_id: 'jed',
      arrival_airport_id: 'ams',
    }),
  ],
  accommodations: [
    {
      id: 'stay-old-1',
      city: 'Medina',
      hotel_name: 'Jayden Hotel',
      check_in_date: '2098-12-06',
      first_night_date: '2098-12-05',
      check_out_date: '2098-12-09',
    },
    {
      id: 'stay-old-2',
      city: 'Mekka',
      hotel_name: 'Voco Makkah',
      check_in_date: '2098-12-09',
      first_night_date: '2098-12-09',
      check_out_date: '2098-12-13',
    },
    {
      id: 'stay-old-3',
      city: 'Mekka',
      hotel_name: 'Address Jabal Omar',
      check_in_date: '2098-12-09',
      check_out_date: '2098-12-13',
      upgrade_of_id: 'stay-old-2',
    },
  ],
  transport: [{ transport_type: 'Bus', transport_date: '2098-12-09', transport_time: '10:00:00' }],
} as unknown as TripWithDetails;
