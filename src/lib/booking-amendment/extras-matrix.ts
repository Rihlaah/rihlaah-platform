/**
 * Card #650 round 3: the pure rules behind the "Extra's" matrix of the amendment wizard
 * (extras as rows, pilgrims as columns, a +/- stepper per cell).
 */

/** The most of one extra a person can get; the number input used to enforce the same limit. */
export const MAX_EXTRA_QUANTITY = 50;

/** The most one person can get of an extra with this maximum per person (card #795). */
export function personQuantityLimit(maxPerPerson: number | null | undefined): number {
  return maxPerPerson === 1 ? 1 : MAX_EXTRA_QUANTITY;
}

/** One stepper click: `delta` more or less, kept between 0 and `max`. */
export function stepExtraQuantity(
  value: number,
  delta: number,
  max: number = MAX_EXTRA_QUANTITY,
): number {
  return Math.min(Math.max(value + delta, 0), max);
}

const ZERO_WIDTH_NON_JOINER = '\u200c';

/**
 * The first letter of the first and of the last word of a name ("Nadia El Idrissi" is "NI").
 * A zero-width non-joiner keeps Arabic letters from joining into one cursive shape.
 */
export function pilgrimInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters.map((word) => Array.from(word)[0].toUpperCase()).join(ZERO_WIDTH_NON_JOINER);
}

export function sumQuantities(quantities: number[]): number {
  return quantities.reduce((total, quantity) => total + quantity, 0);
}

export interface MatrixPerson {
  key: string;
  name: string;
  /** Card #804: 0 = no bed. */
  roomPlaces?: number;
}

export interface MatrixExtra {
  code: string;
  name: string;
  /** Card #795: 1 = a person gets it once. */
  maxPerPerson?: number | null;
  /** Card #804: a hotel upgrade, shown with its price; a person without a bed cannot get it. */
  upgrade?: object;
  unit_price?: number;
}

export type QuantityOf = (ownerKey: string, code: string) => number;
export type QuantityChange = (ownerKey: string, code: string, quantity: number) => void;

/** How many extras one pilgrim gets, over every extra of the matrix. */
export function personTotal(
  personKey: string,
  extras: MatrixExtra[],
  quantityOf: QuantityOf,
): number {
  return sumQuantities(extras.map((extra) => quantityOf(personKey, extra.code)));
}
