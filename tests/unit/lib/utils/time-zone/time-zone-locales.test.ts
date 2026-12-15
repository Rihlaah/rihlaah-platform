import { describe, expect, it } from 'vitest';

import messagesNl from '@/lib/i18n/messages/nl/trips.json';
import { translatorFor } from '@/lib/i18n/server/translator';
import { formatDayOffset } from '@/lib/utils/time-zone/flight-timing';
import { describePlaceTime } from '@/lib/utils/time-zone/place-time';
import { buildStayHint } from '@/lib/utils/time-zone/stay-zone';
import {
  buildTimeZoneOptions,
  CURATED_TIME_ZONES,
  zonePlaceName,
} from '@/lib/utils/time-zone/zone-options';

// Card #703: the time-zone texts in the language of the reader. Dutch stays the
// default of every helper (the other tests cover that).

const THREE_DAYS = 3;
const DECEMBER = new Date('2026-12-14T12:00:00Z');

describe('time-zone catalog', () => {
  it('names every curated zone, in Dutch exactly as the curated list does', () => {
    const places = messagesNl.timeZone.places as Record<string, string>;
    for (const entry of CURATED_TIME_ZONES) {
      expect(places[entry.zone.replaceAll('/', '_')]).toBe(entry.place);
    }
  });
});

describe('time-zone texts in English and Arabic', () => {
  it('names a curated zone in the language', async () => {
    expect(zonePlaceName('Asia/Riyadh', await translatorFor('en', 'trips.timeZone'))).toBe(
      'Saudi Arabia',
    );
    expect(zonePlaceName('Asia/Riyadh', await translatorFor('ar', 'trips.timeZone'))).toBe(
      'المملكة العربية السعودية',
    );
  });

  it('marks the device zone as local time', async () => {
    const translate = await translatorFor('en', 'trips.timeZone');
    const options = buildTimeZoneOptions({
      deviceZone: 'Asia/Riyadh',
      instant: DECEMBER,
      translate,
      locale: 'en',
    });
    expect(options.find((option) => option.value === 'Asia/Riyadh')?.label).toBe(
      'GMT+3 (Saudi Arabia) · local time',
    );
  });

  it('describes a place time with the viewer line', async () => {
    const view = describePlaceTime({
      date: '2026-12-14',
      time: '14:00',
      zone: 'Asia/Riyadh',
      deviceZone: 'Europe/Amsterdam',
      translate: await translatorFor('en', 'trips.timeZone'),
      locale: 'en',
    });
    expect(view.localLine).toBe('= 12:00 local time (GMT+1)');
    expect(view.accessibleName).toBe('time zone GMT+3');
  });

  it('builds the stay hint', async () => {
    const hint = buildStayHint({
      stay: { zone: 'Asia/Riyadh', place: 'Medina' },
      selectedZone: 'Europe/Amsterdam',
      date: '2026-12-14',
      translate: await translatorFor('ar', 'trips.timeZone'),
      locale: 'ar',
    });
    expect(hint?.actionLabel).toBe('استخدم GMT+3');
    expect(hint?.message).toContain('Medina');
  });

  it('counts the days a flight lands later, with Arabic plurals', async () => {
    const english = await translatorFor('en', 'trips.timeZone');
    expect(formatDayOffset(1, english)).toBe('+1 day');
    expect(formatDayOffset(2, english)).toBe('+2 days');
    const arabic = await translatorFor('ar', 'trips.timeZone');
    expect(formatDayOffset(2, arabic)).toBe('+2 يومين');
    expect(formatDayOffset(THREE_DAYS, arabic)).toBe('+3 أيام');
  });
});
