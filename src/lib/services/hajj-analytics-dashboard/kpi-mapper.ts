import type { HajjAnalyticsSummary, HajjKpiView } from './analytics-types';

const ONE_DECIMAL = 10;

export function toKpis(summary: HajjAnalyticsSummary): HajjKpiView {
  const { visitors, registrations, travellers } = summary;
  const conversion = visitors > 0 ? (registrations / visitors) * 100 : 0;
  return {
    visitors,
    registrations,
    conversionPercent: Math.round(conversion * ONE_DECIMAL) / ONE_DECIMAL,
    travellers,
  };
}
