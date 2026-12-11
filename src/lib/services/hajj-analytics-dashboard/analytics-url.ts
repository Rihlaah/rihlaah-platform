import { DEFAULT_PERIOD, isPeriodKey, type PeriodSelection } from './analytics-period';

// Card #687: season and period live in the URL (`?season=<slug>&period=7days`, a custom period adds
// `&from=2026-12-01&to=2026-12-07`), so a reload or a shared link keeps the filter.

export interface AnalyticsUrlState extends PeriodSelection {
  season: string | null;
}

export function parseAnalyticsParams(params: URLSearchParams): AnalyticsUrlState {
  const period = params.get('period');
  return {
    season: params.get('season') || null,
    period: isPeriodKey(period) ? period : DEFAULT_PERIOD,
    customFrom: params.get('from') ?? '',
    customTo: params.get('to') ?? '',
  };
}

export function buildAnalyticsQuery(state: AnalyticsUrlState): string {
  const params = new URLSearchParams();
  if (state.season) {
    params.set('season', state.season);
  }
  if (state.period !== DEFAULT_PERIOD) {
    params.set('period', state.period);
  }
  if (state.period === 'custom') {
    params.set('from', state.customFrom);
    params.set('to', state.customTo);
  }
  return params.toString();
}
