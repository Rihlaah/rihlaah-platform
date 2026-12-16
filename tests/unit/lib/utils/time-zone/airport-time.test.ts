import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { describeAirportTime } from '@/lib/utils/time-zone/airport-time';

describe('describeAirportTime', () => {
  it.each([
    ['nl', 'Tijd ter plaatse (GMT+3)'],
    ['en', 'Local time at the airport (GMT+3)'],
    ['ar', 'التوقيت المحلي في المطار (GMT+3)'],
  ] as const)('keeps the airport clock and names its offset in %s', async (locale, line) => {
    const translate = await translatorFor(locale, 'trips.timeZone');
    expect(
      describeAirportTime({
        date: '2026-12-05',
        time: '18:40:00',
        zone: 'Asia/Riyadh',
        translate,
      }),
    ).toEqual({ time: '18:40', zoneLine: line });
  });

  it('uses the offset of that airport on that date (DST)', async () => {
    const translate = await translatorFor('en', 'trips.timeZone');
    expect(
      describeAirportTime({
        date: '2026-07-01',
        time: '10:00',
        zone: 'Europe/Amsterdam',
        translate,
      }).zoneLine,
    ).toBe('Local time at the airport (GMT+2)');
  });

  it('shows the stored time and no line without a zone', async () => {
    const translate = await translatorFor('nl', 'trips.timeZone');
    expect(
      describeAirportTime({ date: '2026-12-05', time: '04:55:00', zone: null, translate }),
    ).toEqual({ time: '04:55', zoneLine: null });
  });
});
