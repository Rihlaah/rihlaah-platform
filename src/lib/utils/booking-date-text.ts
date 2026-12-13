// Dutch date texts on the public booking page and its timelines.

/** "05-12-2026" for a trip date; the input text itself when it is not a date. */
export function formatBookingDateNumeric(dateString: string | null): string {
  if (!dateString) {
    return '';
  }
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
}

/** "5 december 2026 t/m 19 december 2026". */
export function formatBookingDateRange(startDate: string, endDate: string): string {
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };
  const start = new Date(startDate).toLocaleDateString('nl-NL', options);
  const end = new Date(endDate).toLocaleDateString('nl-NL', options);
  return `${start} t/m ${end}`;
}
