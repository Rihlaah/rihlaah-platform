import { describe, expect, it } from 'vitest';

import { toPackagesOverview } from '@/lib/services/hajj-overview/overview-mapper';

import { flightRow, packageRow, stayRow } from '../../../../stubs/hajj-overview';

// Rows to the packages overview the public page and the site API show.

describe('toPackagesOverview', () => {
  it('orders stays and flights and keeps the clock times as HH:MM', () => {
    const egypt = flightRow({
      sort_order: 1,
      airlines: { id: 'airline-ms', name: 'EgyptAir', iata_code: 'MS' },
      flight_price: 4803,
    });
    const overview = toPackagesOverview([
      packageRow({ hajj_package_flights: [egypt, flightRow()] }),
    ]);

    const [item] = overview!.items;
    expect(item.stays.map((stay) => [stay.city, stay.hotelName])).toEqual([
      ['Medina', 'Novotel Madinah'],
      ['Mekka', 'Voco Makkah by IHG'],
    ]);
    expect(item.stays[0]).toMatchObject({
      stars: 5,
      imageUrl: 'https://img.test/hotel.jpg',
      distanceToMosqueMeters: 300,
      checkInDate: '2027-05-05',
      checkOutDate: '2027-05-09',
    });
    expect(item.flights.map((flight) => flight.airline)).toEqual(['Emirates', 'EgyptAir']);
    expect(item.flights[0].outbound).toEqual({
      departureCity: 'Amsterdam',
      departureIata: 'AMS',
      departureTime: '15:25',
      arrivalCity: 'Medina',
      arrivalIata: 'MED',
      arrivalTime: '03:00',
      arrivalDayOffset: 1,
    });
    expect(item).toMatchObject({
      name: 'Pakket 201',
      category: 'Premium',
      startDate: '2027-05-05',
      endDate: '2027-05-23',
    });
  });

  it('gives a way of a flight only when something of it is filled in', () => {
    const bare = flightRow({
      return_departure_time: null,
      return_arrival_time: null,
      return_departure_airport: null,
      return_arrival_airport: null,
    });
    const onlyTime = flightRow({
      sort_order: 1,
      outbound_departure_airport: null,
      outbound_arrival_airport: null,
      outbound_arrival_time: null,
    });
    const [item] = toPackagesOverview([
      packageRow({ hajj_package_flights: [bare, onlyTime] }),
    ])!.items;

    expect(item.flights[0].return).toBeNull();
    expect(item.flights[1].outbound).toMatchObject({
      departureCity: null,
      departureTime: '15:25',
      arrivalTime: null,
    });
  });

  it('lists a package only with a stay or a flight, and is null without any', () => {
    const empty = packageRow({ id: 'e', hajj_package_stays: [], hajj_package_flights: [] });
    const hotelsOnly = packageRow({ id: 'h', hajj_package_flights: [] });

    expect(toPackagesOverview([empty, hotelsOnly])?.items.map((item) => item.id)).toEqual(['h']);
    expect(toPackagesOverview([empty])).toBeNull();
    expect(toPackagesOverview([])).toBeNull();
  });

  it('collects the room types with a price, largest first', () => {
    const twoAndOne = packageRow({
      id: 'b',
      room_types: ['1-persoons', '2-persoons'],
      hajj_package_flights: [
        flightRow({ price_1_person: 60000, price_3_person: null, price_4_person: null }),
      ],
    });
    const overview = toPackagesOverview([packageRow(), twoAndOne])!;

    expect(overview.roomTypes).toEqual(['4-persoons', '3-persoons', '2-persoons', '1-persoons']);
    expect(overview.currency).toBe('SAR');
    expect(overview.items[0].flights[0].prices).toEqual({
      '2-persoons': 52936.62,
      '3-persoons': 42917.64,
      '4-persoons': 37903.18,
    });
  });

  it('leaves out the price of a room type that is not ticked on the package', () => {
    const overview = toPackagesOverview([packageRow({ room_types: ['4-persoons'] })])!;

    expect(overview.items[0].flights[0].prices).toEqual({ '4-persoons': 37903.18 });
    expect(overview.roomTypes).toEqual(['4-persoons']);
  });

  it('skips a stay or flight whose hotel or airline cannot be read', () => {
    const hidden = { ...stayRow('Medina', 'x', 2), accommodations: null };
    const [item] = toPackagesOverview([
      packageRow({
        hajj_package_stays: [hidden, stayRow('Mekka', 'Voco Makkah by IHG', 1)],
        hajj_package_flights: [flightRow({ airlines: null })],
      }),
    ])!.items;

    expect(item.stays).toHaveLength(1);
    expect(item.flights).toEqual([]);
  });
});
