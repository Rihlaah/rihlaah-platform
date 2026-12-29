import { afterEach, describe, expect, it } from 'vitest';

import { discountCodeDay, dutchToday } from '@/lib/helpers/discount-code-day';

// Card #681, bug 10. A discount code is valid on whole Dutch calendar days:
// fn_apply_discount_code compares (starts_at AT TIME ZONE 'Europe/Amsterdam')::date
// with today in Amsterdam. These helpers give the platform the same days.

const ORIGINAL_TZ = process.env.TZ;
const PROCESS_TIME_ZONES = ['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'];

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(PROCESS_TIME_ZONES)('discountCodeDay in the process zone %s', (zone) => {
  it('keeps a date-only value as that day', () => {
    process.env.TZ = zone;
    expect(discountCodeDay('2026-12-05')).toBe('2026-12-05');
  });

  it('reads the UTC midnight the date picker is stored as on the picked day', () => {
    process.env.TZ = zone;
    expect(discountCodeDay('2026-12-05T00:00:00+00:00')).toBe('2026-12-05');
    expect(discountCodeDay('2026-07-05T00:00:00+00:00')).toBe('2026-07-05');
  });

  it('reads the start of an Amsterdam day on that day, in winter and summer', () => {
    process.env.TZ = zone;
    expect(discountCodeDay('2026-12-04T23:00:00Z')).toBe('2026-12-05');
    expect(discountCodeDay('2026-07-04T22:00:00Z')).toBe('2026-07-05');
  });

  it('reads the last second of an Amsterdam day on that day', () => {
    process.env.TZ = zone;
    expect(discountCodeDay('2026-12-05T22:59:59Z')).toBe('2026-12-05');
    expect(discountCodeDay('2026-12-05T23:00:00Z')).toBe('2026-12-06');
  });

  it('gives today in Amsterdam, not in the process zone', () => {
    process.env.TZ = zone;
    expect(dutchToday(new Date('2026-12-05T22:30:00Z'))).toBe('2026-12-05');
    expect(dutchToday(new Date('2026-12-05T23:30:00Z'))).toBe('2026-12-06');
  });
});

describe('discountCodeDay without a usable value', () => {
  it('gives null for an empty or unreadable value', () => {
    expect(discountCodeDay(null)).toBeNull();
    expect(discountCodeDay(undefined)).toBeNull();
    expect(discountCodeDay('')).toBeNull();
    expect(discountCodeDay('not a date')).toBeNull();
  });
});
