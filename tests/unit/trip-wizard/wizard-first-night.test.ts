import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TRIP_SCHEDULE_SETTINGS,
  tripScheduleSettingsOf,
} from '@/lib/utils/trip-schedule-settings';

import { EARLY_RETURN, flight, SAME_DAY_LANDING, stay, wizard } from './wizard-fixtures';

import type { TripCreationData } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-data';

import {
  outboundLandingOf,
  plannedTrip,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-logistics';

// Card #854: the night of arrival counts as the first hotel night.

function staysFor(values: Partial<TripCreationData>, cutoff?: string) {
  const result = plannedTrip(
    wizard(values),
    tripScheduleSettingsOf({ first_night_cutoff_time: cutoff }),
  );
  return { medina: result.cities[0], mekka: result.cities[1], transport: result.transport };
}

const plan = (data: TripCreationData) => plannedTrip(data, DEFAULT_TRIP_SCHEDULE_SETTINGS);

const landingAt = (time: string) =>
  flight({ flight_date: '2027-01-11', departure_time: '00:30', arrival_time: time });

describe('first hotel night of the first city', () => {
  it('plans the example trip from the night before an early landing', () => {
    const { medina, mekka, transport } = staysFor({});
    expect(medina).toMatchObject({
      first_night_date: '2027-01-10',
      check_in_date: '2027-01-11',
      check_in_time: '07:00',
      check_out_date: '2027-01-14',
    });
    expect(mekka).toMatchObject({
      first_night_date: '2027-01-14',
      check_in_date: '2027-01-14',
      check_out_date: '2027-01-19',
    });
    expect(transport[1]).toMatchObject({ transport_date: '2027-01-14' });
  });

  it.each([
    ['04:00', '2027-01-10', '2027-01-14'],
    ['11:59', '2027-01-10', '2027-01-14'],
    ['12:00', '2027-01-11', '2027-01-15'],
    ['23:00', '2027-01-11', '2027-01-15'],
  ])('starts a stay for a landing at %s on %s', (time, firstNight, checkOut) => {
    const { medina } = staysFor({ heenvlucht: [landingAt(time)] });
    expect(medina).toMatchObject({ first_night_date: firstNight, check_out_date: checkOut });
  });

  it.each([
    ['04:00', '06:00', '2027-01-10'],
    ['07:00', '06:00', '2027-01-11'],
    ['14:00', '15:00:00', '2027-01-10'],
  ])('uses the limit of the organization: %s with %s', (time, cutoff, firstNight) => {
    const { medina } = staysFor({ heenvlucht: [landingAt(time)] }, cutoff);
    expect(medina).toMatchObject({ first_night_date: firstNight });
  });
});

describe('first hotel night chosen by the organizer', () => {
  it('replaces the proposal, and every later date follows it', () => {
    const { medina, mekka } = staysFor({ countNightBefore: false });
    expect(medina).toMatchObject({
      first_night_date: '2027-01-11',
      check_in_date: '2027-01-11',
      check_out_date: '2027-01-15',
    });
    expect(mekka).toMatchObject({ first_night_date: '2027-01-15' });
  });

  it('is kept when the flight changes', () => {
    const chosen = plan(wizard({ countNightBefore: false }));
    const changed = plan({ ...chosen, heenvlucht: [landingAt('03:00')] });
    expect(changed.cities[0]).toMatchObject({ first_night_date: '2027-01-11' });
  });

  it('can count the night before a landing after the limit', () => {
    const { medina } = staysFor({ countNightBefore: true, heenvlucht: [landingAt('14:00')] });
    expect(medina).toMatchObject({ first_night_date: '2027-01-10', check_in_date: '2027-01-11' });
  });

  it('gives way to the proposal once the choice is taken back', () => {
    const chosen = plan(wizard({ countNightBefore: false }));
    const followed = plan({ ...chosen, countNightBefore: undefined });
    expect(followed.cities[0]).toMatchObject({ first_night_date: '2027-01-10' });
  });
});

describe('first hotel night of a later city', () => {
  it('is the check-out date of the previous city after a bus that arrives at night', () => {
    const { mekka } = staysFor({ transportModes: [{ mode: 'bus', busDepartureTime: '20:00' }] });
    expect(mekka).toMatchObject({
      first_night_date: '2027-01-14',
      check_in_date: '2027-01-15',
      check_in_time: '04:00',
      check_out_date: '2027-01-19',
    });
  });

  it('is the check-out date of the previous city after a late train', () => {
    const { mekka } = staysFor({
      transportModes: [{ mode: 'train', trainDepartureTime: '23:00' }],
    });
    expect(mekka).toMatchObject({
      first_night_date: '2027-01-14',
      check_in_date: '2027-01-15',
      check_out_date: '2027-01-19',
    });
  });

  it('counts the entered nights from that date for a city in the middle', () => {
    const result = plan(
      wizard({
        cities: [stay('Medina', 3), stay('Mekka', 3), stay('Taif', 2)],
        transportModes: [
          { mode: 'bus', busDepartureTime: '20:00' },
          { mode: 'bus', busDepartureTime: '10:00' },
        ],
      }),
    );
    expect(result.cities[1]).toMatchObject({
      first_night_date: '2027-01-13',
      check_out_date: '2027-01-16',
    });
    expect(result.cities[2]).toMatchObject({ first_night_date: '2027-01-16' });
  });
});

describe('outboundLandingOf', () => {
  it('is the local day and time the last segment lands', () => {
    const overnight = flight({
      flight_date: '2027-01-10',
      departure_time: '22:00',
      arrival_time: '05:00',
    });
    const data = wizard({ heenvlucht: [SAME_DAY_LANDING, overnight], terugvlucht: [EARLY_RETURN] });
    expect(outboundLandingOf(data)).toEqual({ date: '2027-01-11', time: '05:00' });
  });
});
