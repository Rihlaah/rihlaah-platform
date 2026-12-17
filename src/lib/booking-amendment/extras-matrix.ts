/**
 * Card #650 round 3: the pure rules behind the "Extra's" matrix of the amendment wizard
 * (extras as rows, pilgrims as columns, a +/- stepper per cell).
 */

/** The most of one extra a person can get; the number input used to enforce the same limit. */
export const MAX_EXTRA_QUANTITY = 50;

/** One stepper click: `delta` more or less, kept between 0 and `MAX_EXTRA_QUANTITY`. */
export function stepExtraQuantity(value: number, delta: number): number {
  return Math.min(Math.max(value + delta, 0), MAX_EXTRA_QUANTITY);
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
}

export interface MatrixExtra {
  code: string;
  name: string;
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
