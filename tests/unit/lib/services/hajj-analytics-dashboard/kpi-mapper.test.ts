import { describe, expect, it } from 'vitest';

import { toKpis } from '@/lib/services/hajj-analytics-dashboard/kpi-mapper';

import { emptySummary, fixtureSummary } from '../../../../stubs/hajj-analytics-summary';

// Card #687: the four tiles at the top of the analytics page.

describe('toKpis', () => {
  it('copies the counts and computes the conversion with one decimal', () => {
    expect(toKpis({ ...fixtureSummary, visitors: 300, registrations: 55 })).toEqual({
      visitors: 300,
      registrations: 55,
      conversionPercent: 18.3,
      travellers: 131,
    });
  });

  it('shows a conversion of 0 when nobody visited', () => {
    expect(toKpis({ ...emptySummary(), registrations: 2 }).conversionPercent).toBe(0);
  });
});
