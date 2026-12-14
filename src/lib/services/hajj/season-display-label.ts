// Card #683: the season label is free text typed by the organization ("Hadj 2027"). Everywhere a
// person reads it, it shows with the month of the expected start, built like the SQL function
// hajj_season_slug(label, expected_start_date): the label words equal to the start year or the
// Dutch month name go, then "<maand> <jaar>" is appended ("Hadj 2027" -> "Hadj mei 2027").
// Card #703: the month is written in the language of the visitor ("Hadj May 2027"); the words the
// organization typed stay as typed.

import { type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';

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
const MONTHS_PER_YEAR = 12;
// Any year does: only the month name is read from the date.
const REFERENCE_YEAR = 2000;
const START_DATE_PATTERN = /^(\d{4})-(\d{2})-\d{2}/;
const FALLBACK_NAME = 'Hadj';

function comparable(word: string): string {
  return word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function remainingWords(label: string, skipped: string[]): string[] {
  return label
    .split(/\s+/)
    .filter((word) => word !== '')
    .filter((word) => !skipped.includes(comparable(word)));
}

function monthNameIn(monthIndex: number, locale: EnabledLocale): string {
  if (locale === 'nl') {
    return DUTCH_MONTHS[monthIndex] ?? '';
  }
  const month = new Date(Date.UTC(REFERENCE_YEAR, monthIndex % MONTHS_PER_YEAR, 1));
  return new Intl.DateTimeFormat(intlTagOf(locale), { month: 'long', timeZone: 'UTC' }).format(
    month,
  );
}

/**
 * The label with the month and year of the start date (the month in the visitor's language, Dutch
 * without one); unchanged without a start date. A Dutch month word the organization typed goes too.
 */
export function seasonDisplayLabel(
  label: string,
  expectedStartDate: string | null,
  locale: EnabledLocale = 'nl',
): string {
  const match = expectedStartDate ? START_DATE_PATTERN.exec(expectedStartDate) : null;
  const dutchMonth = match ? DUTCH_MONTHS[Number(match[2]) - 1] : undefined;
  if (!match || !dutchMonth) {
    return label;
  }
  const monthName = monthNameIn(Number(match[2]) - 1, locale);
  const words = remainingWords(label, [dutchMonth, comparable(monthName), match[1]]);
  const name = words.length > 0 ? words.join(' ') : FALLBACK_NAME;
  return `${name} ${monthName} ${match[1]}`;
}
