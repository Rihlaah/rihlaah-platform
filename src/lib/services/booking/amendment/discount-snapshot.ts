import { fromCents, toCents } from './amendment-money';

/**
 * `bookings.discount_snapshot` (backend card #637): the code's rule as it was
 * when the booking was made. Scope values are the enum `per_pax | total`.
 */
export interface DiscountSnapshot {
  code: string | null;
  discount_type: string;
  discount_scope: string | null;
  value: number;
}

const PERCENT_DIVISOR = 100;

export function parseDiscountSnapshot(raw: unknown): DiscountSnapshot | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const source = raw as Record<string, unknown>;
  const value = Number(source.value);
  if (!Number.isFinite(value) || typeof source.discount_type !== 'string') {
    return null;
  }
  return {
    code: typeof source.code === 'string' ? source.code : null,
    discount_type: source.discount_type,
    discount_scope: typeof source.discount_scope === 'string' ? source.discount_scope : null,
    value,
  };
}

function rawDiscountCents(snapshot: DiscountSnapshot, grossCents: number, pax: number): number {
  if (snapshot.discount_type === 'percentage') {
    return (grossCents * snapshot.value) / PERCENT_DIVISOR;
  }
  const valueCents = snapshot.value * PERCENT_DIVISOR;
  return snapshot.discount_scope === 'per_pax' ? valueCents * Math.max(pax, 1) : valueCents;
}

/**
 * TS port of `public.fn_discount_from_snapshot(snapshot, gross_cents, pax)`:
 * the arithmetic of `fn_apply_discount_code` without any validity check —
 * percentage of gross, `per_pax` value × pax, otherwise the fixed value,
 * rounded to cents and capped at gross. A NULL snapshot gives 0.
 */
export function discountFromSnapshot(
  snapshot: DiscountSnapshot | null,
  grossAmount: number,
  pax: number,
): number {
  const grossCents = Math.max(toCents(grossAmount), 0);
  if (!snapshot) {
    return 0;
  }
  const cents = Math.round(rawDiscountCents(snapshot, grossCents, pax));
  return fromCents(Math.min(Math.max(cents, 0), grossCents));
}
