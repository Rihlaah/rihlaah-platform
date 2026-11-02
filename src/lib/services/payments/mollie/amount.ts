// Mollie amounts are strings with exactly two decimals ("12.34") in a named
// currency. Rihlaah only charges in EUR; anything else is rejected rather
// than silently converted.

export interface MollieAmount {
  currency: 'EUR';
  value: string;
}

const CENTS_PER_EURO = 100;
const CENT_DIGITS = 2;
const MOLLIE_VALUE_PATTERN = /^(\d+)\.(\d{2})$/;

export function centsToMollie(amountCents: number): MollieAmount {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new Error(`Invalid amount in cents: ${amountCents}`);
  }
  const euros = Math.floor(amountCents / CENTS_PER_EURO);
  const cents = String(amountCents % CENTS_PER_EURO).padStart(CENT_DIGITS, '0');
  return { currency: 'EUR', value: `${euros}.${cents}` };
}

export function mollieToCents(amount: { currency: string; value: string }): number {
  if (amount.currency !== 'EUR') {
    throw new Error(`Unsupported Mollie currency: ${amount.currency}`);
  }
  const match = MOLLIE_VALUE_PATTERN.exec(amount.value);
  if (!match) {
    throw new Error(`Invalid Mollie amount value: ${amount.value}`);
  }
  return Number(match[1]) * CENTS_PER_EURO + Number(match[2]);
}
