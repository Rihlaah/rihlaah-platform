// An amount as a person types it. Dutch writes "49.096,87", English "49,096.87": a mark followed by
// three digits groups thousands, one followed by one or two digits is the decimal mark.

const PLAIN = /^\d+(?:[.,]\d{1,2})?$/;
const GROUPED_BY_POINTS = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/;
const GROUPED_BY_COMMAS = /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/;

/** NaN when the text is no amount. */
export function parseAmount(text: string): number {
  const compact = text.replace(/\s/g, '');
  if (GROUPED_BY_POINTS.test(compact)) {
    return Number(compact.replace(/\./g, '').replace(',', '.'));
  }
  if (GROUPED_BY_COMMAS.test(compact)) {
    return Number(compact.replace(/,/g, ''));
  }
  return PLAIN.test(compact) ? Number(compact.replace(',', '.')) : Number.NaN;
}
