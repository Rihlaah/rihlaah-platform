const YEAR_LENGTH = 4;
const YEAR_IN_NAME = /\b20\d\d\b/;

/** The year of a season: of its expected start date, else the one in its name. */
export function seasonYear(season: {
  label: string;
  expectedStartDate: string | null;
}): string | null {
  return (
    season.expectedStartDate?.slice(0, YEAR_LENGTH) ||
    (YEAR_IN_NAME.exec(season.label)?.[0] ?? null)
  );
}
