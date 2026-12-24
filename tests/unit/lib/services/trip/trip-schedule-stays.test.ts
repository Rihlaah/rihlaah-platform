import { describe, expect, it } from 'vitest';

import { generateActivitiesFromTripData } from '@/lib/services/trip/trip-schedule-service';

// Card #805: one check-in and one check-out item per stay (a standard hotel with its upgrade
// hotels), for every city of the trip.

type TripInput = Parameters<typeof generateActivitiesFromTripData>[0];

interface Hotel {
  id: string;
  city: string;
  hotel_name: string;
  check_in_date: string;
  check_out_date: string;
  upgrade_of_id?: string | null;
}

function hotel(id: string, city: string, name: string, from: string, to: string): Hotel {
  return { id, city, hotel_name: name, check_in_date: from, check_out_date: to };
}

const VOCO = hotel('voco', 'Mekka', 'VOCO', '2026-12-05', '2026-12-10');
const ADDRESS = { ...VOCO, id: 'address', hotel_name: 'The Address', upgrade_of_id: 'voco' };
const ANWAR = hotel('anwar', 'Medina', 'Anwar', '2026-12-10', '2026-12-14');
const HILTON = hotel('hilton', 'Jeddah', 'Hilton', '2026-12-14', '2026-12-16');
const SWISS = hotel('swiss', 'Mekka', 'Swissotel', '2026-12-14', '2026-12-18');

function bus(route: string, date: string) {
  return {
    route_name: route,
    transport_type: 'bus',
    transport_date: date,
    transport_time: '09:00',
  };
}

const TRANSPORT_COUNT = 5;

function programme(hotels: Hotel[], transport: ReturnType<typeof bus>[] = []) {
  const accommodations = hotels.map((row) => ({
    check_in_time: null,
    check_out_time: null,
    ...row,
  }));
  return generateActivitiesFromTripData({
    id: 'trip-1',
    start_date: '2026-12-05',
    end_date: '2026-12-18',
    flights: [],
    accommodations,
    transport,
  } as TripInput);
}

function summary(activities: ReturnType<typeof programme>) {
  return activities.map((item) => [item.date, item.time, item.name, item.stay_accommodation_id]);
}

function descriptions(activities: ReturnType<typeof programme>) {
  return activities.map((item) => item.description.split('. Houd')[0]);
}

describe('generated programme per stay (card #805)', () => {
  it('creates one check-in and one check-out for one city', () => {
    expect(summary(programme([VOCO]))).toEqual([
      ['2026-12-05', '14:00', 'Inchecken hotel Mekka', 'voco'],
      ['2026-12-10', '13:00', 'Uitchecken hotel Mekka', 'voco'],
    ]);
  });

  it('keeps one item per stay with an upgrade hotel and names both hotels', () => {
    const activities = programme([ADDRESS, VOCO, ANWAR]);

    expect(summary(activities)).toEqual([
      ['2026-12-05', '14:00', 'Inchecken hotel Mekka', 'voco'],
      ['2026-12-10', '13:00', 'Uitchecken hotel Mekka', 'voco'],
      ['2026-12-10', '18:30', 'Inchecken hotel Medina', 'anwar'],
      ['2026-12-14', '13:00', 'Uitchecken hotel Medina', 'anwar'],
    ]);
    expect(descriptions(activities)).toEqual([
      'Inchecken in VOCO of The Address',
      'Uitchecken uit VOCO of The Address',
      'Inchecken in Anwar',
      'Uitchecken uit Anwar',
    ]);
  });

  it('names every upgrade hotel of a stay', () => {
    const fairmont = { ...ADDRESS, id: 'fairmont', hotel_name: 'Fairmont' };

    expect(descriptions(programme([VOCO, ADDRESS, fairmont]))[0]).toBe(
      'Inchecken in VOCO, Fairmont of The Address',
    );
  });

  it('creates items for a third city, checked in at 18:30', () => {
    expect(summary(programme([VOCO, ANWAR, HILTON]))).toEqual([
      ['2026-12-05', '14:00', 'Inchecken hotel Mekka', 'voco'],
      ['2026-12-10', '13:00', 'Uitchecken hotel Mekka', 'voco'],
      ['2026-12-10', '18:30', 'Inchecken hotel Medina', 'anwar'],
      ['2026-12-14', '13:00', 'Uitchecken hotel Medina', 'anwar'],
      ['2026-12-14', '18:30', 'Inchecken hotel Jeddah', 'hilton'],
      ['2026-12-16', '13:00', 'Uitchecken hotel Jeddah', 'hilton'],
    ]);
  });

  it('keeps the items apart when the trip visits the same city twice', () => {
    const activities = programme([VOCO, ANWAR, SWISS]);

    expect(
      activities.filter((item) => item.name === 'Inchecken hotel Mekka').map((item) => item.date),
    ).toEqual(['2026-12-05', '2026-12-14']);
    expect(activities.map((item) => item.stay_accommodation_id)).toEqual([
      'voco',
      'voco',
      'anwar',
      'anwar',
      'swiss',
      'swiss',
    ]);
  });

  it('places every transport once, also with three stays', () => {
    const activities = programme(
      [VOCO, ANWAR, HILTON],
      [
        bus('Airport', '2026-12-05'),
        bus('To Medina', '2026-12-10'),
        bus('To Jeddah', '2026-12-14'),
        bus('Home', '2026-12-16'),
        bus('Ziyarat', '2026-12-07'),
      ],
    );

    expect(activities.filter((item) => item.stay_accommodation_id === undefined)).toHaveLength(
      TRANSPORT_COUNT,
    );
    expect(activities.map((item) => item.name)).toEqual([
      'Airport',
      'Inchecken hotel Mekka',
      'Uitchecken hotel Mekka',
      'To Medina',
      'Inchecken hotel Medina',
      'Uitchecken hotel Medina',
      'To Jeddah',
      'Inchecken hotel Jeddah',
      'Uitchecken hotel Jeddah',
      'Home',
      'Ziyarat',
    ]);
  });
});
