import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { describeActivityTime, isFlightActivity } from '@/lib/utils/time-zone/activity-time';

describe('isFlightActivity', () => {
  it('is true only for the category "Vlucht"', () => {
    expect(isFlightActivity('Vlucht')).toBe(true);
    expect(isFlightActivity('Actie')).toBe(false);
    expect(isFlightActivity(null)).toBe(false);
    expect(isFlightActivity(undefined)).toBe(false);
  });
});

describe('describeActivityTime', () => {
  const flight = {
    activityType: 'Vlucht',
    date: '2026-12-14',
    time: '15:40:00',
    zone: 'Europe/Amsterdam',
  };

  it('a browser in Riyadh reads an Amsterdam flight as 15:40 with the airport line', async () => {
    const translate = await translatorFor('nl', 'trips.timeZone');
    expect(describeActivityTime({ ...flight, deviceZone: 'Asia/Riyadh', translate })).toEqual({
      time: '15:40',
      date: '2026-12-14',
      zoneLine: 'Tijd ter plaatse (GMT+1)',
    });
  });

  it('a browser in the zone of the flight shows no extra line', async () => {
    const translate = await translatorFor('nl', 'trips.timeZone');
    expect(describeActivityTime({ ...flight, deviceZone: 'Europe/Amsterdam', translate })).toEqual({
      time: '15:40',
      date: '2026-12-14',
      zoneLine: null,
    });
  });

  it('another activity is converted to the device clock and has no line', async () => {
    const translate = await translatorFor('nl', 'trips.timeZone');
    expect(
      describeActivityTime({
        ...flight,
        activityType: 'Actie',
        deviceZone: 'Asia/Riyadh',
        translate,
      }),
    ).toEqual({ time: '17:40', date: '2026-12-14', zoneLine: null });
  });

  it('a flight without a zone shows the stored time and no line', async () => {
    const translate = await translatorFor('nl', 'trips.timeZone');
    expect(
      describeActivityTime({ ...flight, zone: null, deviceZone: 'Asia/Riyadh', translate }),
    ).toEqual({ time: '15:40', date: '2026-12-14', zoneLine: null });
  });
});
