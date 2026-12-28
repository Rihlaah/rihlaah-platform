import { afterEach, describe, expect, it } from 'vitest';

import { formatMoment } from '@/lib/utils/time-zone/moment-format';

const ORIGINAL_TZ = process.env.TZ;
const PROCESS_TIME_ZONES = ['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'];
// 13 dec 2026, 13:32 UTC.
const MOMENT = '2026-12-13T13:32:00Z';

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(PROCESS_TIME_ZONES)('with the process time zone %s', (processZone) => {
  it('shows a moment in the given viewer zone as plain text, without a zone label', () => {
    process.env.TZ = processZone;
    expect(formatMoment(MOMENT, 'Asia/Riyadh')).toBe('13-12-2026 16:32');
    expect(formatMoment(MOMENT, 'Europe/Amsterdam')).toBe('13-12-2026 14:32');
    expect(formatMoment(MOMENT, 'America/Los_Angeles')).toBe('13-12-2026 05:32');
  });

  it('moves the calendar day with the viewer zone', () => {
    process.env.TZ = processZone;
    expect(formatMoment('2026-12-13T23:30:00Z', 'Asia/Riyadh')).toBe('14-12-2026 02:30');
    expect(formatMoment('2026-12-13T23:30:00Z', 'America/New_York')).toBe('13-12-2026 18:30');
  });
});

describe('formatMoment', () => {
  it('shows only the day for the date format', () => {
    expect(formatMoment('2026-12-13T23:30:00Z', 'Asia/Riyadh', 'date')).toBe('14-12-2026');
  });

  it('shows only the clock time for the time format', () => {
    expect(formatMoment('2026-12-13T23:30:00Z', 'Asia/Riyadh', 'time')).toBe('02:30');
  });

  it('has no clock time to show for a date-only value in the time format', () => {
    expect(formatMoment('2026-12-13', 'Asia/Riyadh', 'time')).toBeNull();
  });

  it('shows a date-only value as the same calendar day', () => {
    expect(formatMoment('2026-12-13', 'America/Los_Angeles')).toBe('13-12-2026');
  });

  it('returns null for empty or invalid values', () => {
    expect(formatMoment(null, 'Asia/Riyadh')).toBeNull();
    expect(formatMoment('', 'Asia/Riyadh')).toBeNull();
    expect(formatMoment('not a date', 'Asia/Riyadh')).toBeNull();
  });
});
