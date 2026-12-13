import { describe, expect, it } from 'vitest';

import { buildStayHint, findStayZone } from '@/lib/utils/time-zone/stay-zone';

const MAKKAH = {
  city: 'Mekka',
  check_in_date: '2026-12-05',
  check_out_date: '2026-12-12',
  time_zone: 'Asia/Riyadh',
};
const MEDINA = {
  city: 'Medina',
  check_in_date: '2026-12-12',
  check_out_date: '2026-12-16',
  time_zone: 'Asia/Riyadh',
};
const AMSTERDAM_HOTEL = {
  city: 'Amsterdam',
  check_in_date: '2026-12-01',
  check_out_date: '2026-12-04',
  time_zone: 'Europe/Amsterdam',
};

describe('findStayZone', () => {
  it('returns the zone and place of the stay that covers the date', () => {
    expect(findStayZone([AMSTERDAM_HOTEL, MAKKAH, MEDINA], '2026-12-08')).toEqual({
      zone: 'Asia/Riyadh',
      place: 'Mekka',
    });
  });

  it('includes check-in and check-out days', () => {
    expect(findStayZone([MAKKAH], '2026-12-05')?.place).toBe('Mekka');
    expect(findStayZone([MAKKAH], '2026-12-12')?.place).toBe('Mekka');
  });

  it('prefers the stay checked into latest when two stays overlap on a transfer day', () => {
    expect(findStayZone([MAKKAH, MEDINA], '2026-12-12')?.place).toBe('Medina');
  });

  it('returns null when no stay covers the date or the stay has no zone', () => {
    expect(findStayZone([MAKKAH], '2026-12-20')).toBeNull();
    expect(findStayZone([{ ...MAKKAH, time_zone: null }], '2026-12-08')).toBeNull();
    expect(findStayZone([], '2026-12-08')).toBeNull();
    expect(findStayZone([MAKKAH], '')).toBeNull();
  });
});

describe('buildStayHint', () => {
  it('offers a one-tap switch when the group stays in another offset', () => {
    expect(
      buildStayHint({
        stay: { zone: 'Asia/Riyadh', place: 'Medina' },
        selectedZone: 'Europe/Amsterdam',
        date: '2026-12-14',
      }),
    ).toEqual({
      zone: 'Asia/Riyadh',
      message: 'Op 14 dec verblijft de groep in Medina (GMT+3).',
      actionLabel: 'Gebruik GMT+3',
    });
  });

  it('stays silent when the selected zone has the same offset on that date', () => {
    expect(
      buildStayHint({
        stay: { zone: 'Asia/Riyadh', place: 'Medina' },
        selectedZone: 'Africa/Nairobi',
        date: '2026-12-14',
      }),
    ).toBeNull();
  });

  it('compares offsets on the chosen date', () => {
    // Dublin and London share their offset in every season.
    expect(
      buildStayHint({
        stay: { zone: 'Europe/London', place: 'Londen' },
        selectedZone: 'Europe/Dublin',
        date: '2026-07-01',
      }),
    ).toBeNull();
  });

  it('stays silent without a stay or a date', () => {
    expect(
      buildStayHint({ stay: null, selectedZone: 'Europe/Amsterdam', date: '2026-12-14' }),
    ).toBeNull();
    expect(
      buildStayHint({
        stay: { zone: 'Asia/Riyadh', place: 'Medina' },
        selectedZone: 'Europe/Amsterdam',
        date: '',
      }),
    ).toBeNull();
  });
});
