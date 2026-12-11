import { describe, expect, it } from 'vitest';

import { toKpis } from '@/lib/services/hajj-analytics-dashboard/kpi-mapper';

import {
  emptySummary,
  eventRow,
  fixtureSummary,
  summaryWith,
} from '../../../../stubs/hajj-analytics-summary';

// Card #687: the four tiles at the top of the analytics page.

function summaryOf(visitors: number, senders: number, registrations: number) {
  const events = [eventRow({ event_type: 'registration_sent', visitors: senders })];
  return summaryWith(events, { visitors, registrations });
}

describe('toKpis', () => {
  it('copies the database counts', () => {
    expect(toKpis(fixtureSummary)).toMatchObject({
      visitors: fixtureSummary.visitors,
      registrations: fixtureSummary.registrations,
      travellers: fixtureSummary.travellers,
    });
  });

  it('computes the conversion from visitors who sent a registration, with one decimal', () => {
    expect(toKpis(summaryOf(6, 2, 2)).conversionPercent).toBe(33.3);
  });

  it('keeps the database registrations but shows 0% when no tracked visitor registered', () => {
    const kpis = toKpis(summaryOf(1, 0, 2));
    expect(kpis.conversionPercent).toBe(0);
    expect(kpis.registrations).toBe(2);
  });

  it('shows a conversion of 0 when nobody visited', () => {
    expect(toKpis({ ...emptySummary(), registrations: 2 }).conversionPercent).toBe(0);
  });

  it('never goes above 100 on corrupt input', () => {
    expect(toKpis(summaryOf(3, 5, 5)).conversionPercent).toBe(100);
  });
});
