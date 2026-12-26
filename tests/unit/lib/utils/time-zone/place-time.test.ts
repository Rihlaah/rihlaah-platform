import { describe, expect, it } from 'vitest';

import { activityInstantMs, hasPlaceZone, placeClockTime } from '@/lib/utils/time-zone/place-time';

describe('placeClockTime', () => {
  it('is the stored clock time without seconds', () => {
    expect(placeClockTime('01:30:00')).toBe('01:30');
    expect(placeClockTime('14:15')).toBe('14:15');
  });

  it.each([null, undefined, ''])('is empty for %s', (time) => {
    expect(placeClockTime(time)).toBe('');
  });
});

describe('hasPlaceZone', () => {
  it('is true only for a zone that exists', () => {
    expect(hasPlaceZone('Asia/Riyadh')).toBe(true);
    expect(hasPlaceZone('Mars/Olympus_Mons')).toBe(false);
    expect(hasPlaceZone(null)).toBe(false);
    expect(hasPlaceZone(undefined)).toBe(false);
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
