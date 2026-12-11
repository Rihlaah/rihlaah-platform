// Card #687: the bounds of one summary request. The route validates what the browser sends; this
// fills the gaps (no `from`: the season's creation; no `to`: now) and keeps the range inside what
// the database accepts (at most 800 days).

export const MAX_RANGE_DAYS = 800;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_DAY = 1440;
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;
const MAX_DEFAULT_SPAN_DAYS = MAX_RANGE_DAYS - 1;

export interface RangeRequest {
  from: Date | null;
  to: Date | null;
}

export interface ResolvedRange {
  from: Date;
  to: Date;
}

export function isRangeAcceptable(from: Date, to: Date): boolean {
  return to > from && to.getTime() - from.getTime() <= MAX_RANGE_DAYS * MS_PER_DAY;
}

/** `to` defaults to a minute from now, so an event of this very second is included. */
function resolveEnd(request: RangeRequest, now: Date): Date {
  return request.to ?? new Date(now.getTime() + MS_PER_MINUTE);
}

function resolveStart(request: RangeRequest, end: Date, seasonCreatedAt: Date): Date {
  if (request.from) {
    return request.from;
  }
  const earliest = new Date(end.getTime() - MAX_DEFAULT_SPAN_DAYS * MS_PER_DAY);
  const start = seasonCreatedAt > earliest ? seasonCreatedAt : earliest;
  return start < end ? start : new Date(end.getTime() - MS_PER_DAY);
}

export function resolveAnalyticsRange(
  request: RangeRequest,
  seasonCreatedAt: Date,
  now: Date,
): ResolvedRange {
  const to = resolveEnd(request, now);
  return { from: resolveStart(request, to, seasonCreatedAt), to };
}
