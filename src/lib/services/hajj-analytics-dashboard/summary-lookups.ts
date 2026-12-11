import type { HajjAnalyticsEventRow } from './analytics-types';

// Card #687: small reads on the `events` array of the summary. A missing row is zero.

export interface EventQuery {
  type: HajjAnalyticsEventRow['event_type'];
  stepKey?: string | null;
  target?: string | null;
}

function matches(row: HajjAnalyticsEventRow, query: EventQuery): boolean {
  return (
    row.event_type === query.type &&
    (query.stepKey === undefined || row.step_key === query.stepKey) &&
    (query.target === undefined || row.target === query.target)
  );
}

/** Distinct visitors of the one row that matches; rows of one type never overlap per key. */
export function visitorsOf(events: HajjAnalyticsEventRow[], query: EventQuery): number {
  return events.find((row) => matches(row, query))?.visitors ?? 0;
}

export function eventsOfType(
  events: HajjAnalyticsEventRow[],
  type: HajjAnalyticsEventRow['event_type'],
): HajjAnalyticsEventRow[] {
  return events.filter((row) => row.event_type === type);
}

export function percentOf(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}
