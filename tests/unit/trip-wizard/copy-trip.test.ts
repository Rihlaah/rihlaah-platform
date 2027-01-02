import { describe, expect, it } from 'vitest';

import { DEFAULT_TRIP_SCHEDULE_SETTINGS } from '@/lib/utils/trip-schedule-settings';

import type { CopySource } from '@/app/dashboard/organisator/reizen/nieuw/domain/copy-trip';
import type { RoomTypeCount, TripAccommodation, TripFlight, TripTransport } from '@/lib/types';

import { copiedTripData } from '@/app/dashboard/organisator/reizen/nieuw/domain/copy-trip';
import { plannedTrip } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-logistics';

// Card #853: a copied trip has the same flights, hotels, room types and transport on new dates.

const leg = (values: Partial<TripFlight>) =>
  ({
    connection_type: 'met_overstap',
    departure_airport_id: 'a',
    arrival_airport_id: 'b',
    airline_id: 'sv',
    airline: 'Saudia',
    departure_airport: 'X - x',
    arrival_airport: 'Y - y',
    ...values,
  }) as TripFlight;

const SOURCE: CopySource = {
  start_date: '2026-10-16',
  end_date: '2026-10-24',
  type: 'umrah',
  room_count_mode: 'fixed',
  flights: [
    leg({
      flight_type: 'heen',
      leg_order: 2,
      flight_number: 'SV1420',
      departure_date: '2026-10-17',
      departure_time: '01:40:00',
      arrival_time: '02:40:00',
    }),
    leg({
      flight_type: 'heen',
      leg_order: 1,
      flight_number: 'SV200',
      departure_date: '2026-10-16',
      departure_time: '15:40:00',
      arrival_time: '23:25:00',
    }),
    leg({
      flight_type: 'terug',
      leg_order: 1,
      flight_number: 'SV219',
      departure_date: '2026-10-24',
      departure_time: '08:00:00',
      arrival_time: '12:25:00',
    }),
  ],
  accommodations: [
    {
      id: 's2',
      city: 'Mekka',
      hotel_name: 'Voco',
      check_in_date: '2026-10-20',
      first_night_date: '2026-10-20',
      check_out_date: '2026-10-24',
    },
    {
      id: 'u1',
      city: 'Mekka',
      hotel_name: 'The Address',
      check_in_date: '2026-10-20',
      check_out_date: '2026-10-24',
      upgrade_of_id: 's2',
    },
    {
      id: 's1',
      city: 'Medina',
      hotel_name: 'Jayden',
      check_in_date: '2026-10-17',
      first_night_date: '2026-10-16',
      check_out_date: '2026-10-20',
    },
  ] as TripAccommodation[],
  transport: [
    {
      route_name: 'd',
      transport_type: 'Bus',
      transport_date: '2026-10-24',
      transport_time: '02:00:00',
    },
    {
      route_name: 'b',
      transport_type: 'Bus',
      transport_date: '2026-10-20',
      transport_time: '11:00:00',
    },
    {
      route_name: 'a',
      transport_type: 'Bus',
      transport_date: '2026-10-17',
      transport_time: '03:40:00',
    },
  ] as TripTransport[],
};

const ROOM_TYPES = [
  { accommodation_id: 's1', room_type: '2-persoons', count: 4, places: 2 },
  { accommodation_id: 's1', room_type: 'Familiekamer', count: 2, places: 5 },
] as RoomTypeCount[];

const copy = (source: Partial<CopySource> = {}, roomTypes = ROOM_TYPES) =>
  copiedTripData({
    source: { ...SOURCE, ...source },
    roomTypes,
    departureDate: '2027-01-16',
    settings: DEFAULT_TRIP_SCHEDULE_SETTINGS,
  });

const plan = (data: ReturnType<typeof copy>) => plannedTrip(data, DEFAULT_TRIP_SCHEDULE_SETTINGS);

describe('copied flights', () => {
  it('keep their order, numbers and times on the moved dates', () => {
    const { heenvlucht, terugvlucht, flight_numbers: numbers } = copy();
    expect(
      heenvlucht.map((flight) => [flight.flight_number, flight.flight_date, flight.departure_time]),
    ).toEqual([
      ['SV200', '2027-01-16', '15:40'],
      ['SV1420', '2027-01-17', '01:40'],
    ]);
    expect(terugvlucht[0]).toMatchObject({ flight_date: '2027-01-24', airline_id: 'sv' });
    expect(numbers).toEqual({ heen: 'SV200, SV1420', terug: 'SV219' });
  });

  it('move from the first flight, also when the trip starts on another day', () => {
    expect(copy({ start_date: '2026-10-15' }).heenvlucht[0].flight_date).toBe('2027-01-16');
  });
});

describe('copied stays', () => {
  it('keep their order, nights and upgrade hotel', () => {
    const { cities } = copy();
    expect(cities).toMatchObject([
      { city: 'Medina', hotel_name: 'Jayden', nights: 4 },
      { city: 'Mekka', hotel_name: 'Voco', nights: 4, upgrade_hotel_name: 'The Address' },
    ]);
    expect(cities[0]).not.toHaveProperty('upgrade_hotel_name');
  });

  it('follow the automatic first night, and keep another one', () => {
    expect(copy().countNightBefore).toBeUndefined();
    const [mekka, upgrade, medina] = SOURCE.accommodations;
    const older = [mekka, upgrade, { ...medina, first_night_date: null }];
    const copied = copy({ accommodations: older });
    expect(copied.countNightBefore).toBe(false);
    expect(copied.cities[0].nights).toBe(3);
  });

  it('give the dates of the source, moved', () => {
    expect(plan(copy()).cities[1]).toMatchObject({
      first_night_date: '2027-01-20',
      check_out_date: '2027-01-24',
    });
  });
});

describe('copied transport', () => {
  it('keeps the bus and the transfers that were not automatic', () => {
    const copied = copy();
    expect(copied.transportModes).toEqual([{ mode: 'bus', busDepartureTime: '11:00' }]);
    expect(copied.arrivalTransferOverride).toBe(false);
    expect(copied).toMatchObject({
      departureTransferOverride: true,
      departureTransferTime: '02:00',
    });
    expect(plan(copied).transport.map((record) => record.transport_time)).toEqual([
      '03:40',
      '11:00',
      '02:00',
    ]);
  });

  it('recognises a train with the bus before and after it', () => {
    const [departure, bus, arrival] = SOURCE.transport;
    const transport = [
      arrival,
      { ...bus, transport_time: '08:00:00' },
      { ...bus, transport_type: 'Trein', transport_time: '12:00:00' },
      { ...bus, transport_time: '15:00:00' },
      departure,
    ];
    expect(copy({ transport }).transportModes).toEqual([
      {
        mode: 'train',
        trainDepartureTime: '12:00',
        stationTransferTime: '08:00',
        hotelTransferTime: undefined,
      },
    ]);
  });

  it('asks again when the trip had none', () => {
    expect(copy({ transport: [] }).transportModes).toEqual([{ mode: '' }]);
  });
});

describe('copied room types', () => {
  const offeredOf = (roomTypes: RoomTypeCount[]) =>
    copy({}, roomTypes)
      .room_types.filter((type) => type.offered)
      .map(({ room_type: type, places, count, price }) => ({ type, places, count, price }));

  it('are the ones of the trip, without a price', () => {
    expect(offeredOf(ROOM_TYPES)).toEqual([
      { type: '2-persoons', places: 2, count: 4, price: '' },
      { type: 'Familiekamer', places: 5, count: 2, price: '' },
    ]);
    expect(copy().room_count_mode).toBe('fixed');
  });

  it('leave the mode to the organization when the number of rooms was never given', () => {
    const unlimited = ROOM_TYPES.map((row) => ({ ...row, count: 9999 }));
    expect(copy({}, unlimited).room_count_mode).toBeUndefined();
    expect(offeredOf(unlimited)[0].count).toBe(0);
  });

  it('are the four standard types for a trip without any', () => {
    expect(offeredOf([])).toHaveLength(4);
  });
});

describe('a copied trip', () => {
  it('has no name yet and keeps the trip type', () => {
    expect(copy({ type: 'hajj' })).toMatchObject({
      trip_type: 'hajj',
      trip_name: '',
      trip_name_edited: false,
      lead_guide_id: '',
    });
  });

  it('opens with empty flights and a city for a trip that had nothing', () => {
    const copied = copy({ flights: [], accommodations: [], transport: [] });
    expect(copied.heenvlucht).toHaveLength(1);
    expect(copied.heenvlucht[0].flight_date).toBe('2027-01-16');
    expect(copied.cities).toHaveLength(1);
  });
});
