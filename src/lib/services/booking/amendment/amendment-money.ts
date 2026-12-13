const CENTS_PER_EURO = 100;

export function toCents(amount: number): number {
  return Math.round(amount * CENTS_PER_EURO);
}

export function fromCents(cents: number): number {
  return cents / CENTS_PER_EURO;
}

/** Rounds a euro amount to whole cents (removes floating-point noise). */
export function roundMoney(amount: number): number {
  return fromCents(toCents(amount));
}

export function sumMoney(amounts: number[]): number {
  return fromCents(amounts.reduce((total, amount) => total + toCents(amount), 0));
}
