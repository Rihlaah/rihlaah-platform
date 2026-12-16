import { afterEach, describe, expect, it } from 'vitest';

import { activityInstantMs, describePlaceTime } from '@/lib/utils/time-zone/place-time';

const ORIGINAL_TZ = process.env.TZ;
const PROCESS_TIME_ZONES = ['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'];

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(PROCESS_TIME_ZONES)('with the process time zone %s', (processZone) => {
  it('same zone as the device: the stored clock and day', () => {
    process.env.TZ = processZone;
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15',
        zone: 'Asia/Riyadh',
        deviceZone: 'Asia/Riyadh',
      }),
    ).toEqual({ time: '14:15', date: '2026-12-14' });
  });

  it('Amsterdam device viewing a Riyadh time: the Amsterdam clock', () => {
    process.env.TZ = processZone;
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15',
        zone: 'Asia/Riyadh',
        deviceZone: 'Europe/Amsterdam',
      }),
    ).toEqual({ time: '12:15', date: '2026-12-14' });
  });

  it('moves the day: 01:30 in Mecca is 23:30 the day before in Amsterdam', () => {
    process.env.TZ = processZone;
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '01:30:00',
        zone: 'Asia/Riyadh',
        deviceZone: 'Europe/Amsterdam',
      }),
    ).toEqual({ time: '23:30', date: '2026-12-13' });
  });

  it('is DST aware: a July activity in Amsterdam is 10:00 in Riyadh', () => {
    process.env.TZ = processZone;
    expect(
      describePlaceTime({
        date: '2026-07-01',
        time: '09:00',
        zone: 'Europe/Amsterdam',
        deviceZone: 'Asia/Riyadh',
      }),
    ).toEqual({ time: '10:00', date: '2026-07-01' });
  });
});

describe('describePlaceTime without a zone or a device zone', () => {
  it('zone null (old data): the stored time and day, unchanged', () => {
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15:00',
        zone: null,
        deviceZone: 'Europe/Amsterdam',
      }),
    ).toEqual({ time: '14:15', date: '2026-12-14' });
  });

  it('an unknown zone name is treated as no zone', () => {
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15',
        zone: 'Mars/Olympus_Mons',
        deviceZone: 'Asia/Riyadh',
      }),
    ).toEqual({ time: '14:15', date: '2026-12-14' });
  });

  it('device zone not known yet (server render): Amsterdam clock', () => {
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15',
        zone: 'Asia/Riyadh',
        deviceZone: null,
      }),
    ).toEqual({ time: '12:15', date: '2026-12-14' });
  });

  it('bad date or no time: shows what it has', () => {
    expect(
      describePlaceTime({ date: '', time: '14:15', zone: 'Asia/Riyadh', deviceZone: null }),
    ).toEqual({ time: '14:15', date: '' });
    expect(
      describePlaceTime({ date: '2026-12-14', time: null, zone: 'Asia/Riyadh', deviceZone: null })
        .time,
    ).toBe('');
  });
});

describe('activityInstantMs', () => {
  it('orders by the instant when zones are known', () => {
    const amsterdamEvening = activityInstantMs('2026-12-05', '20:00', 'Europe/Amsterdam');
    const riyadhEvening = activityInstantMs('2026-12-05', '20:00', 'Asia/Riyadh');
    expect(riyadhEvening).toBeLessThan(amsterdamEvening);
  });

  it('falls back to plain wall-time order when the zone is null', () => {
    const early = activityInstantMs('2026-12-05', '09:00', null);
    const late = activityInstantMs('2026-12-05', '09:01', null);
    const nextDay = activityInstantMs('2026-12-06', '00:00', null);
    expect(early).toBeLessThan(late);
    expect(late).toBeLessThan(nextDay);
  });
});
