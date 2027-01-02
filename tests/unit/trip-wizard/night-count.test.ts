import { describe, expect, it } from 'vitest';

import { tripScheduleSettingsOf } from '@/lib/utils/trip-schedule-settings';

import { EARLY_RETURN, flight, SAME_DAY_LANDING, stay, wizard } from './wizard-fixtures';

import type { TripCreationData } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-data';

import {
  nightBlocksOf,
  nightsDifference,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/night-count';

// Card #855: the entered nights against the nights the flights ask for. The fixture lands on
// 11 Jan at 04:00 (first hotel night 10 Jan) and flies back on 20 Jan at 01:00 (check-out 19 Jan).

const differenceFor = (values: Partial<TripCreationData>, cutoff = '12:00') =>
  nightsDifference(wizard(values), tripScheduleSettingsOf({ first_night_cutoff_time: cutoff }));

const mekkaNights = (nights: number) => ({ cities: [stay('Medina', 4), stay('Mekka', nights)] });

describe('nightsDifference', () => {
  it.each([
    ['nine nights match', 5, 0],
    ['one night is not assigned', 4, -1],
    ['one night is too many', 6, 1],
  ])('says %s', (_case, nights, difference) => {
    expect(differenceFor(mekkaNights(nights))).toBe(difference);
  });

  it('counts every night as unassigned before any is entered', () => {
    expect(differenceFor({ cities: [stay('Medina', 0), stay('Mekka', 0)] })).toBe(-9);
  });

  it('follows the first night the organizer chose', () => {
    expect(differenceFor({ countNightBefore: false })).toBe(1);
  });

  it('follows the limit of the organization', () => {
    expect(differenceFor({}, '03:00')).toBe(1);
  });

  it('dates a return flight without its own date on the trip end date', () => {
    const undated = { ...EARLY_RETURN, flight_date: '' };

    expect(differenceFor({ terugvlucht: [undated] })).toBe(0);
  });

  it('ignores an edited check-out time', () => {
    const edited = { ...stay('Mekka', 5), check_out_time: '23:00', check_out_time_override: true };

    expect(differenceFor({ cities: [stay('Medina', 4), edited] })).toBe(0);
  });

  // 00:30 puts this transfer on the departure day itself, one day after the automatic pickup.
  it('ignores an edited departure transfer time', () => {
    const edited = { departureTransferOverride: true, departureTransferTime: '00:30' };

    expect(differenceFor(edited)).toBe(0);
  });

  it.each([
    ['a return flight', { terugvlucht: [flight({ flight_date: '2027-01-20' })] }],
    ['any return segment', { terugvlucht: [] }],
    ['a landing', { heenvlucht: [{ ...SAME_DAY_LANDING, arrival_time: '' }] }],
    ['any outbound segment', { heenvlucht: [] }],
    ['a landing date', { start_date: '', heenvlucht: [{ ...SAME_DAY_LANDING, flight_date: '' }] }],
  ])('cannot tell without %s', (_case, values) => {
    expect(differenceFor(values)).toBeNull();
  });
});

describe('nightBlocksOf', () => {
  const cities = [stay('Medina', 2), stay('Mekka', 1)];

  it('gives every night to a city and leaves the others open', () => {
    expect(nightBlocksOf(wizard({ cities }), 4)).toEqual([
      { cityIndex: 0, isExtra: false },
      { cityIndex: 0, isExtra: false },
      { cityIndex: 1, isExtra: false },
      { cityIndex: null, isExtra: false },
    ]);
  });

  it('marks the nights after the return flight', () => {
    const blocks = nightBlocksOf(wizard({ cities }), 2);
    expect(blocks).toHaveLength(3);
    expect(blocks[2]).toEqual({ cityIndex: 1, isExtra: true });
  });
});
