/* eslint-disable no-magic-numbers -- expected values of the fixture */
import { describe, expect, it } from 'vitest';

import { resolvePeriodRange } from '@/lib/services/hajj-analytics-dashboard/analytics-period';
import {
  buildAnalyticsQuery,
  parseAnalyticsParams,
} from '@/lib/services/hajj-analytics-dashboard/analytics-url';

// Card #687: the period filter. Bounds are the browser's local days; the range is half open.

const NOW = new Date(2026, 11, 11, 15, 30);
const NONE = { customFrom: '', customTo: '' };

function localDay(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()} ${date.getHours()}:${date.getMinutes()}`;
}

function rangeOf(period: Parameters<typeof resolvePeriodRange>[0]['period']) {
  const range = resolvePeriodRange({ period, ...NONE }, NOW);
  if (range.kind !== 'range') {
    throw new Error('expected a range');
  }
  return [localDay(range.from), localDay(range.to)];
}

describe('resolvePeriodRange', () => {
  it('today runs from this midnight to the next', () => {
    expect(rangeOf('today')).toEqual(['2026-12-11 0:0', '2026-12-12 0:0']);
  });

  it('the last 7 days include today', () => {
    expect(rangeOf('7days')).toEqual(['2026-12-5 0:0', '2026-12-12 0:0']);
  });

  it('the last 30 days include today', () => {
    expect(rangeOf('30days')).toEqual(['2026-11-12 0:0', '2026-12-12 0:0']);
  });

  it('the whole season leaves the bounds to the server', () => {
    expect(resolvePeriodRange({ period: 'season', ...NONE }, NOW)).toEqual({ kind: 'season' });
  });

  it('a custom period runs from the first day until the end of the last day', () => {
    const range = resolvePeriodRange(
      { period: 'custom', customFrom: '2026-12-01', customTo: '2026-12-07' },
      NOW,
    );

    expect(range.kind === 'range' && [localDay(range.from), localDay(range.to)]).toEqual([
      '2026-12-1 0:0',
      '2026-12-8 0:0',
    ]);
  });

  it.each([
    ['empty dates', '', ''],
    ['an end before the start', '2026-12-07', '2026-12-01'],
    ['text', 'morgen', 'overmorgen'],
  ])('a custom period with %s is invalid', (_name, customFrom, customTo) => {
    expect(resolvePeriodRange({ period: 'custom', customFrom, customTo }, NOW)).toEqual({
      kind: 'invalid',
    });
  });
});

describe('analytics URL state', () => {
  it('reads the season and period, with "whole season" as the default', () => {
    expect(parseAnalyticsParams(new URLSearchParams(''))).toEqual({
      season: null,
      period: 'season',
      customFrom: '',
      customTo: '',
    });
    expect(parseAnalyticsParams(new URLSearchParams('season=a&period=7days')).period).toBe('7days');
  });

  it('falls back to the default for an unknown period', () => {
    expect(parseAnalyticsParams(new URLSearchParams('period=kerst')).period).toBe('season');
  });

  it('writes only what differs from the default', () => {
    expect(buildAnalyticsQuery({ season: null, period: 'season', ...NONE })).toBe('');
    expect(buildAnalyticsQuery({ season: 'a', period: '30days', ...NONE })).toBe(
      'season=a&period=30days',
    );
  });

  it('writes the dates of a custom period and reads them back', () => {
    const state = {
      season: 'a',
      period: 'custom' as const,
      customFrom: '2026-12-01',
      customTo: '2026-12-07',
    };

    expect(parseAnalyticsParams(new URLSearchParams(buildAnalyticsQuery(state)))).toEqual(state);
  });
});
