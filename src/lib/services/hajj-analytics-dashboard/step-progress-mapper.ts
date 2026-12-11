import { REGISTER_STEP_KEY } from '@/lib/services/hajj/guide-state';

import { percentOf, visitorsOf } from './summary-lookups';

import type {
  AnalyticsSeasonContent,
  HajjAnalyticsEventRow,
  HajjAnalyticsSummary,
  HajjPhaseProgress,
  HajjStepProgressRow,
  HajjStepProgressView,
} from './analytics-types';

// Card #687: per step of the guide, how many visitors opened it and how many marked it done. The
// registration step is also done for everyone whose registration was sent: the two overlap, so the
// larger number counts.

function completedOf(events: HajjAnalyticsEventRow[], stepKey: string): number {
  const marked = visitorsOf(events, { type: 'step_complete', stepKey });
  return stepKey === REGISTER_STEP_KEY
    ? Math.max(marked, visitorsOf(events, { type: 'registration_sent' }))
    : marked;
}

function scaleOf(
  summary: HajjAnalyticsSummary,
  rows: { opened: number; completed: number }[],
): number {
  return Math.max(summary.visitors, ...rows.map((row) => Math.max(row.opened, row.completed)));
}

function rowsOf(summary: HajjAnalyticsSummary, season: AnalyticsSeasonContent) {
  return season.steps.map((step) => ({
    step,
    opened: visitorsOf(summary.events, { type: 'step_view', stepKey: step.key }),
    completed: completedOf(summary.events, step.key),
    whereAmIPicks: visitorsOf(summary.events, { type: 'where_am_i', stepKey: step.key }),
  }));
}

function toStepRow(
  { step, opened, completed, whereAmIPicks }: ReturnType<typeof rowsOf>[number],
  scale: number,
): HajjStepProgressRow {
  return {
    key: step.key,
    number: step.number,
    title: step.title,
    opened,
    completed,
    openedPercent: percentOf(opened, scale),
    completedPercent: percentOf(completed, scale),
    whereAmIPicks,
  };
}

function groupByPhase(
  rows: ReturnType<typeof rowsOf>,
  scale: number,
  phaseTitles: string[],
): HajjPhaseProgress[] {
  const phases = [...new Set(rows.map(({ step }) => step.phase))].sort(
    (first, second) => first - second,
  );
  return phases.map((phase) => ({
    phase,
    title: phaseTitles[phase - 1] ?? `Fase ${phase}`,
    steps: rows.filter(({ step }) => step.phase === phase).map((row) => toStepRow(row, scale)),
  }));
}

export function toStepProgress(
  summary: HajjAnalyticsSummary,
  season: AnalyticsSeasonContent,
): HajjStepProgressView {
  const rows = rowsOf(summary, season);
  return {
    phases: groupByPhase(rows, scaleOf(summary, rows), season.phaseTitles),
    alreadyRegisteredVisitors: visitorsOf(summary.events, { type: 'already_registered' }),
    whereAmIVisitors: rows.reduce((total, row) => total + row.whereAmIPicks, 0),
  };
}
