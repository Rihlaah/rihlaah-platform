// Dutch date formatting for the Hajj page. Dates are calendar dates (YYYY-MM-DD)
// and are formatted in UTC so the time zone of the server never shifts a day.

const DUTCH_MONTHS = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
];
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

interface DateParts {
  year: number;
  month: number;
  day: number;
}

function partsOf(isoDate: string): DateParts | null {
  const match = DATE_PATTERN.exec(isoDate);
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : null;
}

function monthName(parts: DateParts): string {
  return DUTCH_MONTHS[parts.month - 1] ?? '';
}

/** "1 mei 2027" */
export function formatDutchDate(isoDate: string): string {
  const parts = partsOf(isoDate);
  return parts ? `${parts.day} ${monthName(parts)} ${parts.year}` : isoDate;
}

/** "1 mei" */
export function formatDutchDayMonth(isoDate: string): string {
  const parts = partsOf(isoDate);
  return parts ? `${parts.day} ${monthName(parts)}` : isoDate;
}

/** "1 mei – 25 mei 2027": the year is shown once. */
export function formatDutchDateRange(startDate: string, endDate: string): string {
  const start = partsOf(startDate);
  const end = partsOf(endDate);
  if (!start || !end) {
    return `${startDate} – ${endDate}`;
  }
  if (start.year === end.year) {
    return `${formatDutchDayMonth(startDate)} – ${formatDutchDate(endDate)}`;
  }
  return `${formatDutchDate(startDate)} – ${formatDutchDate(endDate)}`;
}

/** "28 november 2026" from a timestamp, in Dutch civil time. */
export function formatDutchTimestampDate(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return timestamp;
  }
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(parsed);
  return formatDutchDate(iso);
}
