// Demo Travel checkout template: shared formatting helpers.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

const EURO_FORMATTER = new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// "€ 5.190,00"
export function formatEuro(amount: number): string {
  return EURO_FORMATTER.format(amount);
}

// tel: links accept only digits and a leading "+"; the Dutch "(0)" trunk
// prefix in "+31 (0)20 …" must not be dialled.
export function telHref(phone: string): string {
  return `tel:${phone.replace(/\(0\)/g, '').replace(/[^+\d]/g, '')}`;
}
