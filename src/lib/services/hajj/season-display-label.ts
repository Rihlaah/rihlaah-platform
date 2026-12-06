// Card #683: the season label is free text typed by the organization ("Hadj 2027"). Everywhere a
// person reads it, it shows with the month of the expected start, built like the SQL function
// hajj_season_slug(label, expected_start_date): the label words equal to the start year or the
// Dutch month name go, then "<maand> <jaar>" is appended ("Hadj 2027" -> "Hadj mei 2027").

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
const START_DATE_PATTERN = /^(\d{4})-(\d{2})-\d{2}/;
const FALLBACK_NAME = 'Hadj';

function comparable(word: string): string {
  return word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function remainingWords(label: string, monthName: string, yearText: string): string[] {
  return label
    .split(/\s+/)
    .filter((word) => word !== '')
    .filter((word) => ![monthName, yearText].includes(comparable(word)));
}

/** The label with the Dutch month and year of the start date; unchanged without a start date. */
export function seasonDisplayLabel(label: string, expectedStartDate: string | null): string {
  const match = expectedStartDate ? START_DATE_PATTERN.exec(expectedStartDate) : null;
  const monthName = match ? DUTCH_MONTHS[Number(match[2]) - 1] : undefined;
  if (!match || !monthName) {
    return label;
  }
  const words = remainingWords(label, monthName, match[1]);
  const name = words.length > 0 ? words.join(' ') : FALLBACK_NAME;
  return `${name} ${monthName} ${match[1]}`;
}
