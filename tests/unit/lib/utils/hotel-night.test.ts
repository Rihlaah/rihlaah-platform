import { describe, expect, it } from 'vitest';

import { firstNightCutoff, hotelNightStart, proposedFirstNight } from '@/lib/utils/hotel-night';

// Card #854: the night of arrival counts as the first hotel night.

describe('hotelNightStart', () => {
  it('is the stored first night', () => {
    const stay = { check_in_date: '2027-01-15', first_night_date: '2027-01-14' };
    expect(hotelNightStart(stay)).toBe('2027-01-14');
  });

  it.each([null, undefined, ''])('is the check-in date when the first night is %j', (night) => {
    const stay = { check_in_date: '2027-01-15', first_night_date: night };
    expect(hotelNightStart(stay)).toBe('2027-01-15');
  });
});

describe('firstNightCutoff', () => {
  it.each([
    ['09:30', '09:30'],
    ['09:30:00', '09:30'],
    ['00:00:00', '00:00'],
  ])('reads %s as %s', (stored, cutoff) => {
    expect(firstNightCutoff(stored)).toBe(cutoff);
  });

  it.each([null, undefined, '', 'noon', '25:00'])('is 12:00 for %j', (stored) => {
    expect(firstNightCutoff(stored)).toBe('12:00');
  });
});

describe('proposedFirstNight', () => {
  const proposal = (time: string, cutoff?: string) =>
    proposedFirstNight({ date: '2027-01-11', time }, cutoff);

  it.each([
    ['04:00', '2027-01-10'],
    ['11:59', '2027-01-10'],
    ['12:00', '2027-01-11'],
    ['23:00', '2027-01-11'],
  ])('with a 12:00 limit, a landing at %s gives %s', (time, firstNight) => {
    expect(proposal(time)).toBe(firstNight);
  });

  it.each([
    ['05:59', '06:00', '2027-01-10'],
    ['06:00', '06:00:00', '2027-01-11'],
    ['14:00', '15:00', '2027-01-10'],
    ['00:00', '00:00', '2027-01-11'],
  ])('with a landing at %s and a %s limit gives %s', (time, cutoff, firstNight) => {
    expect(proposal(time, cutoff)).toBe(firstNight);
  });

  it('goes back into the previous year', () => {
    expect(proposedFirstNight({ date: '2027-01-01', time: '04:00' })).toBe('2026-12-31');
  });

  it('keeps the landing date when the landing time is unknown', () => {
    expect(proposal('')).toBe('2027-01-11');
  });

  it('proposes nothing without a landing date', () => {
    expect(proposedFirstNight({ date: '', time: '04:00' })).toBe('');
  });
});
