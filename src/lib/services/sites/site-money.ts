import { toCents } from '@/lib/services/booking/creation/server-total-guard';

// Card #756: the database stores euros (numeric); the site API speaks cents.
export function centsOf(amount: unknown): number {
  const value = Number(amount);
  return Number.isFinite(value) ? toCents(value) : 0;
}

export function nullableCentsOf(amount: unknown): number | null {
  return amount === null || amount === undefined ? null : centsOf(amount);
}
