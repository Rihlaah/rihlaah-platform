// The six days of the Hajj (8 to 13 Dhul Hijjah) with their expected dates. The dates follow the Umm
// al-Qura calendar; the moon sighting can move them by a day, and the page says so.

const DAYS = [
  ['Mina', 'Je gaat in ihram en reist naar Mina. Daar bid je en blijf je slapen.'],
  [
    'Arafat',
    'De belangrijkste dag. Je bent tot zonsondergang op Arafat en slaapt daarna in Muzdalifah.',
  ],
  [
    'Mina en Mekka',
    'Het Offerfeest. Je gooit steentjes, er wordt geofferd, je haar wordt geknipt en je verricht de tawaf.',
  ],
  ['Mina', 'Je gooit steentjes bij de drie zuilen en blijft slapen in Mina.'],
  ['Mina', 'Opnieuw de drie zuilen. Wie wil, vertrekt voor zonsondergang uit Mina.'],
  [
    'Mina en Mekka',
    'Wie bleef, gooit voor het laatst. Voor je vertrek uit Mekka verricht je de afscheidstawaf.',
  ],
];

export const DEFAULT_HAJJ_DAYS: ReadonlyArray<readonly [string, string]> = DAYS.map(
  ([place, text]) => [place, text] as const,
);

const FIRST_DAY = 8;
const HAJJ_MONTH = 12;
const DAY_MS = 86_400_000;
const HIJRI_YEAR_DAYS = 354.367;
// 1 Muharram 1448.
const ANCHOR = { year: 1448, time: Date.parse('2026-06-16T00:00:00Z') };
// 8 Dhul Hijjah is day 333 or 334 of the year; the window leaves room for the rounding.
const SEARCH = { from: 320, to: 345 };

const HIJRI = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});
const DUTCH = new Intl.DateTimeFormat('nl-NL', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'long',
});

function isFirstDay(time: number, hijriYear: number): boolean {
  const parts = HIJRI.formatToParts(new Date(time));
  const numberOf = (type: string) =>
    parseInt(parts.find((part) => part.type === type)?.value ?? '');
  return (
    numberOf('day') === FIRST_DAY &&
    numberOf('month') === HAJJ_MONTH &&
    numberOf('year') === hijriYear
  );
}

function firstDayOf(hijriYear: number): number | null {
  const yearStart = ANCHOR.time + Math.round((hijriYear - ANCHOR.year) * HIJRI_YEAR_DAYS) * DAY_MS;
  for (let day = SEARCH.from; day < SEARCH.to; day++) {
    const time = yearStart + day * DAY_MS;
    if (isFirstDay(time, hijriYear)) {
      return time;
    }
  }
  return null;
}

export interface HajjDay {
  date: string | null;
  hijri: string;
  place: string;
  text: string;
}

export function hajjDaysOf(
  hijriYear: number,
  customDays: ReadonlyArray<readonly [string, string]> | null = null,
): { year: number | null; days: HajjDay[] } {
  const first = firstDayOf(hijriYear);
  const days = (customDays ?? DAYS).map(([place, text], index) => ({
    date: first === null ? null : DUTCH.format(new Date(first + index * DAY_MS)),
    hijri: `${FIRST_DAY + index} Dhul Hijjah`,
    place,
    text,
  }));
  return { year: first === null ? null : new Date(first).getUTCFullYear(), days };
}

const VALID_MONTHS_AFTER = 6;

/** The day until which a passport must be valid: six months after the first day of the Hajj. */
export function passportValidUntil(hijriYear: number): string | null {
  const first = firstDayOf(hijriYear);
  if (first === null) {
    return null;
  }
  const date = new Date(first);
  date.setUTCMonth(date.getUTCMonth() + VALID_MONTHS_AFTER);
  return date.toISOString().slice(0, 'yyyy-mm-dd'.length);
}
