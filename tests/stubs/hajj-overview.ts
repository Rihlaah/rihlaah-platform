import type {
  OverviewFlightRow,
  OverviewPackageRow,
  OverviewStayRow,
} from '@/lib/services/hajj-overview/overview-rows';

// Rows of the packages overview as PostgREST returns them (the data of package 201 of the
// Celebrity Hajj price list: two airlines).

export const AIRLINE_ID = 'bbbbbbbb-1111-4111-8111-000000000001';

export function stayRow(
  city: string,
  hotel: string,
  sortOrder: number,
  dates: [string | null, string | null] = [null, null],
): OverviewStayRow {
  return {
    check_in_date: dates[0],
    check_out_date: dates[1],
    sort_order: sortOrder,
    accommodations: {
      name: hotel,
      stars: 5,
      image_url: 'https://img.test/hotel.jpg',
      distance_to_mosque_meters: 300,
      cities: { name: city },
    },
  };
}

export function flightRow(overrides: Partial<OverviewFlightRow> = {}): OverviewFlightRow {
  return {
    flight_price: 6208,
    note: null,
    sort_order: 0,
    price_1_person: null,
    price_2_person: 52936.62,
    price_3_person: 42917.64,
    price_4_person: 37903.18,
    outbound_departure_time: '15:25:00',
    outbound_arrival_time: '03:00:00',
    outbound_arrival_day_offset: 1,
    return_departure_time: '07:50:00',
    return_arrival_time: '20:00:00',
    return_arrival_day_offset: 0,
    airlines: { id: AIRLINE_ID, name: 'Emirates', iata_code: 'EK' },
    outbound_departure_airport: { city: 'Amsterdam', iata_code: 'AMS' },
    outbound_arrival_airport: { city: 'Medina', iata_code: 'MED' },
    return_departure_airport: { city: 'Jeddah', iata_code: 'JED' },
    return_arrival_airport: { city: 'Amsterdam', iata_code: 'AMS' },
    ...overrides,
  };
}

export function packageRow(overrides: Partial<OverviewPackageRow> = {}): OverviewPackageRow {
  return {
    id: 'aaaaaaaa-1111-4111-8111-000000000201',
    name: 'Pakket 201',
    category: 'Premium',
    room_types: ['2-persoons', '3-persoons', '4-persoons'],
    start_date: '2027-05-05',
    end_date: '2027-05-23',
    hajj_package_stays: [
      stayRow('Mekka', 'Voco Makkah by IHG', 1, ['2027-05-09', '2027-05-23']),
      stayRow('Medina', 'Novotel Madinah', 0, ['2027-05-05', '2027-05-09']),
    ],
    hajj_package_flights: [flightRow()],
    ...overrides,
  };
}
