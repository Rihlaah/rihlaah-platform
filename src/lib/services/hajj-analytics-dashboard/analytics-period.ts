// Card #687: the period filter of the analytics page. Bounds are computed in the browser's local
// time (the organiser's own "today"); the range is half open: from <= created_at < to.

export const PERIOD_KEYS = ['today', '7days', '30days', 'season', 'custom'] as const;
export type AnalyticsPeriodKey = (typeof PERIOD_KEYS)[number];

export const DEFAULT_PERIOD: AnalyticsPeriodKey = 'season';

export const PERIOD_LABELS: Record<AnalyticsPeriodKey, string> = {
  today: 'Vandaag',
  '7days': 'Laatste 7 dagen',
  '30days': 'Laatste 30 dagen',
  season: 'Hele seizoen',
  custom: 'Aangepast',
};

const DAYS_BY_PERIOD: Partial<Record<AnalyticsPeriodKey, number>> = {
  today: 1,
  '7days': 7,
  '30days': 30,
};

const DATE_INPUT = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The whole season: the server decides the bounds (season start until now). */
export interface SeasonRange {
  kind: 'season';
}
export interface DateRange {
  kind: 'range';
  from: string;
  to: string;
}
/** A custom period that is incomplete or ends before it starts. */
export interface InvalidRange {
  kind: 'invalid';
}
export type AnalyticsRange = SeasonRange | DateRange | InvalidRange;

export interface PeriodSelection {
  period: AnalyticsPeriodKey;
  /** `YYYY-MM-DD`, only for the custom period. */
  customFrom: string;
  customTo: string;
}

export function isPeriodKey(value: string | null): value is AnalyticsPeriodKey {
  return PERIOD_KEYS.some((key) => key === value);
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function parseDateInput(value: string): Date | null {
  const match = DATE_INPUT.exec(value);
  if (!match) {
    return null;
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function customRange(customFrom: string, customTo: string): AnalyticsRange {
  const first = parseDateInput(customFrom);
  const last = parseDateInput(customTo);
  if (!first || !last || last < first) {
    return { kind: 'invalid' };
  }
  return { kind: 'range', from: first.toISOString(), to: addLocalDays(last, 1).toISOString() };
}

/** The last N local days including today: from the start of the first day to the start of tomorrow. */
function lastDays(now: Date, days: number): AnalyticsRange {
  return {
    kind: 'range',
    from: addLocalDays(startOfLocalDay(now), 1 - days).toISOString(),
    to: addLocalDays(startOfLocalDay(now), 1).toISOString(),
  };
}

export function resolvePeriodRange(selection: PeriodSelection, now: Date): AnalyticsRange {
  if (selection.period === 'season') {
    return { kind: 'season' };
  }
  if (selection.period === 'custom') {
    return customRange(selection.customFrom, selection.customTo);
  }
  return lastDays(now, DAYS_BY_PERIOD[selection.period] ?? 1);
}
