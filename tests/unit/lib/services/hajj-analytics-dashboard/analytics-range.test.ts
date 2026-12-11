/* eslint-disable no-magic-numbers -- expected values of the fixture */
import { describe, expect, it } from 'vitest';

import {
  isRangeAcceptable,
  resolveAnalyticsRange,
} from '@/lib/services/hajj-analytics-dashboard/analytics-range';

// Card #687: the bounds of one summary request.

const NOW = new Date('2026-12-11T12:00:00Z');
const CREATED = new Date('2026-11-01T09:00:00Z');
const DAY = 86_400_000;

describe('resolveAnalyticsRange', () => {
  it('defaults to the season start until a minute from now', () => {
    const range = resolveAnalyticsRange({ from: null, to: null }, CREATED, NOW);

    expect(range.from).toEqual(CREATED);
    expect(range.to.getTime() - NOW.getTime()).toBe(60_000);
  });

  it('keeps explicit bounds', () => {
    const from = new Date('2026-12-01T00:00:00Z');
    const to = new Date('2026-12-08T00:00:00Z');

    expect(resolveAnalyticsRange({ from, to }, CREATED, NOW)).toEqual({ from, to });
  });

  it('never defaults to more than 800 days', () => {
    const ancient = new Date('2020-01-01T00:00:00Z');

    const range = resolveAnalyticsRange({ from: null, to: null }, ancient, NOW);

    expect(isRangeAcceptable(range.from, range.to)).toBe(true);
  });

  it('starts a day before an explicit end that precedes the season', () => {
    const to = new Date('2026-10-01T00:00:00Z');

    const range = resolveAnalyticsRange({ from: null, to }, CREATED, NOW);

    expect(range.to.getTime() - range.from.getTime()).toBe(DAY);
  });
});

describe('isRangeAcceptable', () => {
  it('needs an end after the start', () => {
    expect(isRangeAcceptable(NOW, NOW)).toBe(false);
    expect(isRangeAcceptable(NOW, new Date(NOW.getTime() - DAY))).toBe(false);
  });

  it('allows 800 days and refuses more', () => {
    expect(isRangeAcceptable(NOW, new Date(NOW.getTime() + 800 * DAY))).toBe(true);
    expect(isRangeAcceptable(NOW, new Date(NOW.getTime() + 801 * DAY))).toBe(false);
  });
});
