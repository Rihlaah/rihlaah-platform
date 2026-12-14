import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

// Card #703: the Hijri date of the organizer dashboard. The date service answers
// English text ("05 Rajab 1448 AH") and a day-month-year string ("05-07-1448").
// Dutch shows the text as it always did; English and Arabic write the date from
// the numbers with their own month names (catalog `organization.dashboard.hijri`).

export interface HijriParts {
  day: number;
  month: number;
  year: number;
}

const HIJRI_DATE_PATTERN = /^(\d{1,2})-(\d{1,2})-(\d{4})$/;
const MONTHS_IN_HIJRI_YEAR = 12;

/** "05-07-1448" (day-month-year) as numbers, or null when it is not a Hijri date. */
export function parseHijriApiDate(value: string | null | undefined): HijriParts | null {
  const match = value ? HIJRI_DATE_PATTERN.exec(value) : null;
  if (!match) {
    return null;
  }
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const valid = day >= 1 && month >= 1 && month <= MONTHS_IN_HIJRI_YEAR;
  return valid ? { day, month, year } : null;
}

interface HijriDateInput {
  locale: EnabledLocale;
  /** The English text of the date service, shown as it is in Dutch. */
  serviceText: string;
  parts: HijriParts | null;
  /** The translator of `organization.dashboard`. */
  translate: Translate;
}

export function hijriDateText({ locale, serviceText, parts, translate }: HijriDateInput): string {
  if (locale === 'nl' || !parts) {
    return serviceText;
  }
  return translate('hijri.date', {
    day: parts.day,
    month: translate(`hijri.months.${parts.month}`),
    year: parts.year,
  });
}
