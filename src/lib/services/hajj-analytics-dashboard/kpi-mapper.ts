import { visitorsOf } from './summary-lookups';

import type { HajjAnalyticsSummary, HajjKpiView } from './analytics-types';

const ONE_DECIMAL = 10;
const MAX_PERCENT = 100;

// Conversion = share of tracked visitors who sent a registration (the funnel's last step), so
// registrations made by hand or before tracking never push it above 100.
function conversionPercentOf(summary: HajjAnalyticsSummary): number {
  const { visitors, events } = summary;
  if (visitors <= 0) {
    return 0;
  }
  const senders = visitorsOf(events, { type: 'registration_sent' });
  const percent = Math.min((senders / visitors) * 100, MAX_PERCENT);
  return Math.round(percent * ONE_DECIMAL) / ONE_DECIMAL;
}

export function toKpis(summary: HajjAnalyticsSummary): HajjKpiView {
  const { visitors, registrations, travellers } = summary;
  return { visitors, registrations, conversionPercent: conversionPercentOf(summary), travellers };
}
