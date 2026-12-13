// Card #687: number and date text of the analytics page, in Dutch.

const NUMBER_FORMAT = new Intl.NumberFormat('nl-NL');
const PERCENT_FORMAT = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });
const DAY_FORMAT = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short' });

export function formatCount(value: number): string {
  return NUMBER_FORMAT.format(value);
}

export function formatPercent(value: number): string {
  return `${PERCENT_FORMAT.format(value)}%`;
}

export function visitorsText(value: number): string {
  return value === 1 ? '1 bezoeker' : `${formatCount(value)} bezoekers`;
}

/** `2026-12-11` as "11 dec."; the date is read as a local day, never shifted by a time zone. */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return DAY_FORMAT.format(new Date(year, month - 1, date));
}
