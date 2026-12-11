import type {
  HajjDeviceType,
  HajjEventType,
  HajjVisitorSource,
} from '@/lib/services/hajj-analytics/hajj-event-types';
import type { HajjDashboardSeason } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #687: shapes of the Hajj analytics dashboard. `HajjAnalyticsSummary` is what the database
// function `rpc_hajj_analytics_summary` returns (.frugal-fable/687/CONTRACT.md §2);
// `HajjAnalyticsView` is what the browser receives, every number ready to show.

export interface HajjAnalyticsEventRow {
  event_type: HajjEventType;
  step_key: string | null;
  target: string | null;
  visitors: number;
  count: number;
}

export interface HajjAnalyticsSummary {
  season_id: string;
  visitors: number;
  registrations: number;
  travellers: number;
  first_event_at: string | null;
  events: HajjAnalyticsEventRow[];
  daily: { day: string; visitors: number; registrations: number }[];
  sources: { source: HajjVisitorSource; visitors: number }[];
  devices: { device_type: HajjDeviceType; visitors: number }[];
}

/** What the mappers need to know about the season: its steps, FAQ and which documents it asks. */
export interface AnalyticsSeasonContent {
  steps: { key: string; number: number; phase: number; title: string }[];
  phaseTitles: string[];
  faqQuestions: string[];
  hasPhotoStep: boolean;
  hasPassportStep: boolean;
}

export interface HajjKpiView {
  visitors: number;
  registrations: number;
  /** Registrations as a percentage of visitors, one decimal; 0 without visitors. */
  conversionPercent: number;
  travellers: number;
}

export interface HajjFunnelRow {
  key: string;
  label: string;
  visitors: number;
  /** Share of the widest row (the page viewers), whole percent. */
  percentOfVisitors: number;
  /** Visitors lost since the previous row, whole percent; null for the first row. */
  dropPercentFromPrevious: number | null;
}

export interface HajjFunnelView {
  rows: HajjFunnelRow[];
  /** The step transition that loses the largest share; null without data or without a loss. */
  biggestDrop: { fromLabel: string; toLabel: string; dropPercent: number } | null;
}

export interface HajjStepProgressRow {
  key: string;
  number: number;
  title: string;
  opened: number;
  completed: number;
  /** Bar widths as whole percent of the scale (the visitors of the period). */
  openedPercent: number;
  completedPercent: number;
  whereAmIPicks: number;
}

export interface HajjPhaseProgress {
  phase: number;
  title: string;
  steps: HajjStepProgressRow[];
}

export interface HajjStepProgressView {
  phases: HajjPhaseProgress[];
  alreadyRegisteredVisitors: number;
  whereAmIVisitors: number;
}

export interface HajjClickRow {
  label: string;
  visitors: number;
  clicks: number;
}

export interface HajjFormProblemRow {
  label: string;
  visitors: number;
  count: number;
}

export interface HajjFormProblemsView {
  attempts: number;
  errorCount: number;
  rows: HajjFormProblemRow[];
}

export interface HajjDailyPoint {
  day: string;
  visitors: number;
  registrations: number;
}

export interface HajjShareRow {
  key: string;
  label: string;
  visitors: number;
  percent: number;
}

export interface HajjAnalyticsView {
  seasons: HajjDashboardSeason[];
  season: HajjDashboardSeason | null;
  /** ISO moment of the season's first recorded event, ever; null when it has none. */
  firstEventAt: string | null;
  kpis: HajjKpiView;
  funnel: HajjFunnelView;
  stepProgress: HajjStepProgressView;
  clicks: HajjClickRow[];
  formProblems: HajjFormProblemsView;
  daily: HajjDailyPoint[];
  sources: HajjShareRow[];
  devices: HajjShareRow[];
}
