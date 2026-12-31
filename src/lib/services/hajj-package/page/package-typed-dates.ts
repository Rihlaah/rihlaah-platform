// The Celebrity Hajj package page takes dates as text, dd-mm-jjjj, the way celebrityhajj.nl does.
// The form keeps holding ISO dates; anything that is not a date yet is held as typed, so that the
// schema of the route refuses it. Client safe.

const TYPED = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const BARE_DIGITS = /^(\d{3,}|\d{2}-\d{2}\d+)$/;
const DAY_LENGTH = 2;
const DAY_MONTH_LENGTH = 4;
const FULL_LENGTH = 8;

export const TYPED_DATE_LENGTH = 10;

/** "14-03-1984" -> "1984-03-14"; text that is not an existing date stays as it is. */
export function storedDateOf(typed: string): string {
  const [, day = '', month = '', year = ''] = TYPED.exec(typed.trim()) ?? [];
  if (!year) {
    return typed;
  }
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  const exists = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
  return exists ? iso : typed;
}

/** "1984-03-14" -> "14-03-1984"; other text stays as it is. */
export function typedDateOf(stored: string): string {
  const [, year, month, day] = ISO.exec(stored) ?? [];
  return year ? `${day}-${month}-${year}` : stored;
}

/** Puts the dashes in while digits are typed: a number keyboard has none. */
export function withDateDashes(value: string, inputType = ''): string {
  if (inputType.startsWith('delete') || !BARE_DIGITS.test(value)) {
    return value;
  }
  const digits = value.replace('-', '').slice(0, FULL_LENGTH);
  const parts = [
    digits.slice(0, DAY_LENGTH),
    digits.slice(DAY_LENGTH, DAY_MONTH_LENGTH),
    digits.slice(DAY_MONTH_LENGTH),
  ];
  return parts.filter(Boolean).join('-');
}
