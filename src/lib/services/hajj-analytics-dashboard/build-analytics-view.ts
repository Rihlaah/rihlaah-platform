import { toClickRows } from './click-rows-mapper';
import { toFormProblems } from './form-problems-mapper';
import { toFunnel } from './funnel-mapper';
import { toKpis } from './kpi-mapper';
import { toDeviceRows, toSourceRows } from './share-mapper';
import { toStepProgress } from './step-progress-mapper';

import type {
  AnalyticsSeasonContent,
  HajjAnalyticsSummary,
  HajjAnalyticsView,
} from './analytics-types';
import type { HajjDashboardSeason } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

export interface AnalyticsViewInput {
  summary: HajjAnalyticsSummary;
  season: AnalyticsSeasonContent;
  seasons: HajjDashboardSeason[];
  selected: HajjDashboardSeason;
}

/** Pure: the RPC's JSON and the season's texts in, the view the page renders out. */
export function buildAnalyticsView({
  summary,
  season,
  seasons,
  selected,
}: AnalyticsViewInput): HajjAnalyticsView {
  return {
    seasons,
    season: selected,
    firstEventAt: summary.first_event_at,
    kpis: toKpis(summary),
    funnel: toFunnel(summary, season),
    stepProgress: toStepProgress(summary, season),
    clicks: toClickRows(summary, season),
    formProblems: toFormProblems(summary),
    daily: summary.daily.map(({ day, visitors, registrations }) => ({
      day,
      visitors,
      registrations,
    })),
    sources: toSourceRows(summary.sources),
    devices: toDeviceRows(summary.devices),
  };
}

const NO_DATA_VIEW: Omit<HajjAnalyticsView, 'seasons'> = {
  season: null,
  firstEventAt: null,
  kpis: { visitors: 0, registrations: 0, conversionPercent: 0, travellers: 0 },
  funnel: { rows: [], biggestDrop: null },
  stepProgress: { phases: [], alreadyRegisteredVisitors: 0, whereAmIVisitors: 0 },
  clicks: [],
  formProblems: { attempts: 0, errorCount: 0, rows: [] },
  daily: [],
  sources: [],
  devices: [],
};

/** An organisation without a season: nothing to measure yet. */
export function buildEmptyAnalyticsView(seasons: HajjDashboardSeason[]): HajjAnalyticsView {
  return { ...NO_DATA_VIEW, seasons };
}
