// The trip the wizard tests start from: a same-day landing, Medina and Mekka and an early return.

import type { TripCreationData } from '@/app/dashboard/organisator/reizen/nieuw/wizard-logistics';
import type { FlightSegmentData } from '@/lib/types';

export function flight(values: Partial<FlightSegmentData>): FlightSegmentData {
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

export function stay(city: string, nights: number): TripCreationData['cities'][number] {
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

export const SAME_DAY_LANDING = flight({
  flight_date: '2027-01-11',
  departure_time: '01:00',
  arrival_time: '04:00',
});

export const EARLY_RETURN = flight({ flight_date: '2027-01-20', departure_time: '01:00' });

export function wizard(values: Partial<TripCreationData>): TripCreationData {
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
