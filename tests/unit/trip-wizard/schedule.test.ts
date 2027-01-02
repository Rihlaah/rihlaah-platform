import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TRIP_SCHEDULE_SETTINGS,
  tripScheduleSettingsOf,
} from '@/lib/utils/trip-schedule-settings';

import { flight, stay, wizard } from './wizard-fixtures';

import type { ScheduleTime } from '@/app/dashboard/organisator/reizen/nieuw/domain/schedule';
import type { TripCreationData } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-data';

import {
  scheduleDaysOf,
  withScheduleTime,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/schedule';
import { plannedTrip } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-logistics';

// Card #853: the schedule of the design, from Amsterdam over Jeddah and back.

const TRIP = wizard({
  cities: [stay('Medina', 4), stay('Mekka', 4)],
  transportModes: [{ mode: 'bus' }],
  heenvlucht: [
    flight({
      flight_number: 'SV200',
      flight_date: '2027-01-16',
      departure_airport: 'Amsterdam - Schiphol',
      departure_time: '15:40',
      arrival_airport: 'Jeddah - King Abdulaziz',
      arrival_time: '23:25',
    }),
    flight({
      flight_number: 'SV1420',
      flight_date: '2027-01-17',
      departure_airport: 'Jeddah - King Abdulaziz',
      departure_time: '01:40',
      arrival_airport: 'Medina - Prince Mohammad',
      arrival_time: '02:40',
    }),
  ],
  terugvlucht: [
    flight({
      flight_number: 'SV219',
      flight_date: '2027-01-24',
      departure_airport: 'Jeddah - King Abdulaziz',
      departure_time: '08:00',
      arrival_airport: 'Amsterdam - Schiphol',
      arrival_time: '12:25',
    }),
  ],
});

const plan = (data: TripCreationData) => plannedTrip(data, DEFAULT_TRIP_SCHEDULE_SETTINGS);

const linesOf = (data: TripCreationData) =>
  scheduleDaysOf(plan(data)).map(({ date, rows }) => [
    date,
    rows.map((row) => `${row.time} ${row.kind} ${row.text.key}`),
  ]);

const timeOf = (data: TripCreationData, edit: ScheduleTime) =>
  scheduleDaysOf(plan(data))
    .flatMap((day) => day.rows)
    .find((row) => JSON.stringify(row.edit) === JSON.stringify(edit))?.time;

describe('scheduleDaysOf', () => {
  it('follows the journey day by day', () => {
    expect(linesOf(TRIP)).toEqual([
      ['2027-01-16', ['15:40 flight departure', '23:25 flight landing']],
      [
        '2027-01-17',
        [
          '01:40 flight departure',
          '02:40 flight landing',
          '03:40 bus toHotel',
          '05:40 hotel checkIn',
        ],
      ],
      ['2027-01-20', ['09:30 hotel checkOut', '10:00 bus between', '18:00 hotel checkIn']],
      [
        '2027-01-24',
        [
          '00:30 hotel checkOut',
          '01:00 bus toAirport',
          '08:00 flight departure',
          '12:25 flight landing',
        ],
      ],
    ]);
  });

  it('shows the buses to and from the station around a train', () => {
    const byTrain = { ...TRIP, transportModes: [{ mode: 'train' as const }] };
    expect(linesOf(byTrain)[2]).toEqual([
      '2027-01-20',
      [
        '06:30 hotel checkOut',
        '07:00 bus toStation',
        '10:00 train between',
        '13:00 bus toHotel',
        '14:00 hotel checkIn',
      ],
    ]);
  });

  it('uses the times of the organization', () => {
    const settings = tripScheduleSettingsOf({
      arrival_transfer_after_landing_minutes: 90,
      check_in_after_transfer_minutes: 30,
      check_out_before_departure_minutes: 60,
      intercity_departure_time: '14:00',
      bus_to_check_in_minutes: 300,
      airport_transfer_before_flight_minutes: 240,
    });
    const { cities, transport } = plannedTrip(TRIP, settings);
    expect(transport.map((record) => record.transport_time)).toEqual(['04:10', '14:00', '04:00']);
    expect(cities[0]).toMatchObject({ check_in_time: '04:40', check_out_time: '13:00' });
    expect(cities[1]).toMatchObject({ check_in_time: '19:00', check_out_time: '03:00' });
  });
});

describe('a night train', () => {
  it('leaves the hotel on the check-out day and travels after midnight', () => {
    const night = {
      ...TRIP,
      transportModes: [{ mode: 'train' as const, trainDepartureTime: '01:00' }],
    };
    const { cities, transport } = plan(night);
    expect(transport[1]).toMatchObject({ transport_date: '2027-01-20', transport_time: '22:00' });
    expect(transport[2]).toMatchObject({ transport_date: '2027-01-21', transport_time: '01:00' });
    expect(cities[0]).toMatchObject({ check_out_date: '2027-01-20', check_out_time: '21:30' });
    expect(cities[1]).toMatchObject({
      first_night_date: '2027-01-20',
      check_in_date: '2027-01-21',
    });
  });
});

describe('a check-out just after midnight', () => {
  it('never falls on the day before the bus', () => {
    const early = { ...TRIP, departureTransferOverride: true, departureTransferTime: '00:10' };
    expect(plan(early).cities[1]).toMatchObject({
      check_out_date: '2027-01-24',
      check_out_time: '00:00',
    });
  });
});

describe('withScheduleTime', () => {
  const edits: Array<[string, ScheduleTime]> = [
    ['the arrival bus', { kind: 'arrival' }],
    ['the departure bus', { kind: 'departure' }],
    ['the bus between the cities', { kind: 'bus', index: 0 }],
    ['a check-in', { kind: 'checkIn', index: 1 }],
    ['a check-out', { kind: 'checkOut', index: 0 }],
  ];

  it.each(edits)('changes the time of %s', (_case, edit) => {
    expect(timeOf(withScheduleTime(TRIP, edit, '06:15'), edit)).toBe('06:15');
  });

  it.each(['train', 'toStation', 'toHotel'] as const)('changes the time of %s', (kind) => {
    const byTrain = { ...TRIP, transportModes: [{ mode: 'train' as const }] };
    const edit = { kind, index: 0 };
    expect(timeOf(withScheduleTime(byTrain, edit, '09:15'), edit)).toBe('09:15');
  });

  it('lets the check-in and check-out follow a moved bus', () => {
    const edited = withScheduleTime(TRIP, { kind: 'checkIn', index: 1 }, '20:00');
    const moved = plan(withScheduleTime(edited, { kind: 'bus', index: 0 }, '13:00'));
    expect(moved.cities[0].check_out_time).toBe('12:30');
    expect(moved.cities[1].check_in_time).toBe('21:00');
  });

  it('puts a check-in before the bus on the next day', () => {
    const late = withScheduleTime(TRIP, { kind: 'bus', index: 0 }, '20:00');
    const { cities } = plan(withScheduleTime(late, { kind: 'checkIn', index: 1 }, '02:00'));
    expect(cities[1]).toMatchObject({ check_in_date: '2027-01-21', check_in_time: '02:00' });
  });
});
