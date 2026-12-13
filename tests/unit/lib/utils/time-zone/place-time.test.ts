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
  it('same offset as the device: badge says "lokale tijd", no second line', () => {
    process.env.TZ = processZone;
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15',
        zone: 'Asia/Riyadh',
        deviceZone: 'Asia/Riyadh',
      }),
    ).toEqual({
      time: '14:15',
      badge: 'GMT+3 · lokale tijd',
      accessibleName: 'tijdzone GMT+3 · lokale tijd',
      localLine: null,
      localTime: null,
    });
  });

  it('counts a different zone with the same offset on that date as local', () => {
    process.env.TZ = processZone;
    const view = describePlaceTime({
      date: '2026-12-14',
      time: '14:15',
      zone: 'Asia/Riyadh',
      deviceZone: 'Africa/Nairobi',
    });
    expect(view.badge).toBe('GMT+3 · lokale tijd');
    expect(view.localLine).toBeNull();
  });

  it('different offset: plain badge and a muted line with the viewer time', () => {
    process.env.TZ = processZone;
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15',
        zone: 'Asia/Riyadh',
        deviceZone: 'Europe/Amsterdam',
      }),
    ).toEqual({
      time: '14:15',
      badge: 'GMT+3',
      accessibleName: 'tijdzone GMT+3',
      localLine: '= 12:15 lokale tijd (GMT+1)',
      localTime: '12:15',
    });
  });

  it('appends the local day when it differs from the event day', () => {
    process.env.TZ = processZone;
    const view = describePlaceTime({
      date: '2026-12-14',
      time: '01:15',
      zone: 'Asia/Riyadh',
      deviceZone: 'America/New_York',
    });
    expect(view.localLine).toBe('= 17:15 lokale tijd (GMT-5), zo 13 dec');
  });

  it('is DST aware: a July activity in Amsterdam shows GMT+2', () => {
    process.env.TZ = processZone;
    const view = describePlaceTime({
      date: '2026-07-01',
      time: '09:00',
      zone: 'Europe/Amsterdam',
      deviceZone: 'Asia/Riyadh',
    });
    expect(view.badge).toBe('GMT+2');
    expect(view.localLine).toBe('= 10:00 lokale tijd (GMT+3)');
  });
});

describe('describePlaceTime without a zone or a device zone', () => {
  it('zone null (old data): shows the time as today, no badge, no second line', () => {
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15:00',
        zone: null,
        deviceZone: 'Asia/Riyadh',
      }),
    ).toEqual({
      time: '14:15',
      badge: null,
      accessibleName: null,
      localLine: null,
      localTime: null,
    });
  });

  it('an unknown zone name is treated as no zone', () => {
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15',
        zone: 'Mars/Olympus_Mons',
        deviceZone: 'Asia/Riyadh',
      }).badge,
    ).toBeNull();
  });

  it('device zone not known yet (server render): only the plain badge', () => {
    expect(
      describePlaceTime({
        date: '2026-12-14',
        time: '14:15',
        zone: 'Asia/Riyadh',
        deviceZone: null,
      }),
    ).toEqual({
      time: '14:15',
      badge: 'GMT+3',
      accessibleName: 'tijdzone GMT+3',
      localLine: null,
      localTime: null,
    });
  });

  it('bad date or time: shows what it has without a badge', () => {
    expect(
      describePlaceTime({ date: '', time: '14:15', zone: 'Asia/Riyadh', deviceZone: 'Asia/Riyadh' })
        .badge,
    ).toBeNull();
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
