import { REGISTER_STEP_KEY } from '@/lib/services/hajj/guide-state';

import { percentOf, visitorsOf } from './summary-lookups';

import type {
  AnalyticsSeasonContent,
  HajjAnalyticsSummary,
  HajjFunnelRow,
  HajjFunnelView,
} from './analytics-types';

// Card #687: the sign-up funnel. Each row is a count of distinct visitors that reached that point
// (a visitor counts once, however often they come back).

interface FunnelDefinition {
  key: string;
  label: string;
  visitors: number;
}

function definitionsOf(
  summary: HajjAnalyticsSummary,
  season: AnalyticsSeasonContent,
): FunnelDefinition[] {
  const { events } = summary;
  const firstStepKey = season.steps[0]?.key ?? REGISTER_STEP_KEY;
  const all: Array<FunnelDefinition & { shown: boolean }> = [
    {
      key: 'page',
      label: 'Pagina bekeken',
      visitors: visitorsOf(events, { type: 'page_view' }),
      shown: true,
    },
    {
      key: 'first-step',
      label: 'Stappenplan bekeken (stap 1)',
      visitors: visitorsOf(events, { type: 'step_view', stepKey: firstStepKey }),
      shown: true,
    },
    {
      key: 'form',
      label: 'Formulier begonnen',
      visitors: visitorsOf(events, { type: 'form_start' }),
      shown: true,
    },
    {
      key: 'photo',
      label: 'Pasfoto toegevoegd',
      visitors: visitorsOf(events, { type: 'photo_added', target: 'pasfoto' }),
      shown: season.hasPhotoStep,
    },
    {
      key: 'passport',
      label: 'Paspoortkopie toegevoegd',
      visitors: visitorsOf(events, { type: 'photo_added', target: 'passport' }),
      shown: season.hasPassportStep,
    },
    {
      key: 'sent',
      label: 'Aanmelding verstuurd',
      visitors: visitorsOf(events, { type: 'registration_sent' }),
      shown: true,
    },
  ];
  return all
    .filter((row) => row.shown)
    .map(({ key, label, visitors }) => ({ key, label, visitors }));
}

function dropPercent(previous: number, current: number): number {
  return previous > 0 && current < previous ? percentOf(previous - current, previous) : 0;
}

function toRows(definitions: FunnelDefinition[]): HajjFunnelRow[] {
  const widest = Math.max(0, ...definitions.map((row) => row.visitors));
  return definitions.map((row, index) => ({
    ...row,
    percentOfVisitors: percentOf(row.visitors, widest),
    dropPercentFromPrevious:
      index === 0 ? null : dropPercent(definitions[index - 1].visitors, row.visitors),
  }));
}

function biggestDropOf(rows: HajjFunnelRow[]): HajjFunnelView['biggestDrop'] {
  let best: HajjFunnelView['biggestDrop'] = null;
  rows.forEach((row, index) => {
    const drop = row.dropPercentFromPrevious ?? 0;
    if (drop > (best?.dropPercent ?? 0)) {
      best = { fromLabel: rows[index - 1].label, toLabel: row.label, dropPercent: drop };
    }
  });
  return best;
}

export function toFunnel(
  summary: HajjAnalyticsSummary,
  season: AnalyticsSeasonContent,
): HajjFunnelView {
  const rows = toRows(definitionsOf(summary, season));
  return { rows, biggestDrop: biggestDropOf(rows) };
}
