import { afterEach, describe, expect, it } from 'vitest';

import { instantToWallTime, wallTimeToInstant } from '@/lib/utils/time-zone/wall-time';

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
  it('turns a wall time in a zone into the instant it happens', () => {
    process.env.TZ = processZone;
    expect(wallTimeToInstant('2026-12-05', '10:25', 'Europe/Amsterdam')?.toISOString()).toBe(
      '2026-12-05T09:25:00.000Z',
    );
    expect(wallTimeToInstant('2026-12-05', '18:40', 'Asia/Riyadh')?.toISOString()).toBe(
      '2026-12-05T15:40:00.000Z',
    );
    expect(wallTimeToInstant('2026-07-01', '12:10', 'America/New_York')?.toISOString()).toBe(
      '2026-07-01T16:10:00.000Z',
    );
  });

  it('uses the offset of the event date, not of today', () => {
    process.env.TZ = processZone;
    expect(wallTimeToInstant('2026-07-01', '10:00', 'Europe/Amsterdam')?.toISOString()).toBe(
      '2026-07-01T08:00:00.000Z',
    );
    expect(wallTimeToInstant('2026-12-01', '10:00', 'Europe/Amsterdam')?.toISOString()).toBe(
      '2026-12-01T09:00:00.000Z',
    );
  });

  it('turns an instant back into the wall time of a zone', () => {
    process.env.TZ = processZone;
    const instant = new Date('2026-12-05T15:40:00Z');
    expect(instantToWallTime(instant, 'Asia/Riyadh')).toEqual({
      date: '2026-12-05',
      time: '18:40',
    });
    expect(instantToWallTime(instant, 'Europe/Amsterdam')).toEqual({
      date: '2026-12-05',
      time: '16:40',
    });
    expect(instantToWallTime(new Date('2026-12-05T23:30:00Z'), 'Asia/Riyadh')).toEqual({
      date: '2026-12-06',
      time: '02:30',
    });
  });
});

describe('wallTimeToInstant edge cases', () => {
  it('accepts database times with seconds', () => {
    expect(wallTimeToInstant('2026-12-05', '10:25:00', 'Europe/Amsterdam')?.toISOString()).toBe(
      '2026-12-05T09:25:00.000Z',
    );
  });

  it('returns null for unusable input', () => {
    expect(wallTimeToInstant('', '10:25', 'Asia/Riyadh')).toBeNull();
    expect(wallTimeToInstant('2026-12-05', '', 'Asia/Riyadh')).toBeNull();
    expect(wallTimeToInstant('2026-12-05', '25:00', 'Asia/Riyadh')).toBeNull();
    expect(wallTimeToInstant('2026-02-30', '10:00', 'Asia/Riyadh')).toBeNull();
    expect(wallTimeToInstant('2026-12-05', '10:25', 'Mars/Olympus_Mons')).toBeNull();
  });

  it('resolves a wall time that does not exist (spring forward) to the following hour', () => {
    // Amsterdam jumps from 02:00 to 03:00 on 2027-03-28.
    expect(wallTimeToInstant('2027-03-28', '02:30', 'Europe/Amsterdam')?.toISOString()).toBe(
      '2027-03-28T01:30:00.000Z',
    );
  });

  it('resolves a wall time that happens twice (fall back) to the first one', () => {
    // Amsterdam repeats 02:00-03:00 on 2026-10-25; the first pass is still CEST.
    expect(wallTimeToInstant('2026-10-25', '02:30', 'Europe/Amsterdam')?.toISOString()).toBe(
      '2026-10-25T00:30:00.000Z',
    );
  });
});
