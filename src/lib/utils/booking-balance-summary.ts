// Money position of a booking as computed by the backend function
// public.booking_balance (card #631). The platform only reads it: every
// "paid" / "open" / "credit" figure on screen comes from this shape.

export interface BookingBalance {
  total_amount: number;
  received: number;
  refunded: number;
  refund_pending: number;
  net_paid: number;
  /** total_amount - net_paid. Negative means the booker has a credit (tegoed). */
  balance: number;
}

export interface FallbackPayment {
  amount: number | string | null;
  stripe_status: string | null;
}

export interface FallbackBalanceInput {
  totalAmount: number;
  payments: FallbackPayment[];
  isCancelled: boolean;
}

const BALANCE_FIELDS = [
  'total_amount',
  'received',
  'refunded',
  'refund_pending',
  'net_paid',
  'balance',
] as const;

function roundToCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function firstRow(raw: unknown): unknown {
  return Array.isArray(raw) ? raw[0] : raw;
}

function readNumber(source: Record<string, unknown>, field: string): number | null {
  const value = Number(source[field]);
  return source[field] === null || source[field] === undefined || !Number.isFinite(value)
    ? null
    : value;
}

/** Parses a balance object or the one-row array an rpc returns; null when incomplete. */
export function parseBookingBalance(raw: unknown): BookingBalance | null {
  const row = firstRow(raw);
  if (typeof row !== 'object' || row === null) {
    return null;
  }
  const source = row as Record<string, unknown>;
  const values = BALANCE_FIELDS.map((field) => readNumber(source, field));
  if (values.some((value) => value === null)) {
    return null;
  }
  const [total_amount, received, refunded, refund_pending, net_paid, balance] = values as number[];
  return { total_amount, received, refunded, refund_pending, net_paid, balance };
}

function sumSuccessfulPayments(payments: FallbackPayment[]): number {
  return payments
    .filter((payment) => payment.stripe_status === 'paid' || payment.stripe_status === 'succeeded')
    .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
}

/**
 * Last resort for a backend that predates booking_balance: the old client-side
 * sum of paid rows, open amount clamped at 0 and 0 once cancelled.
 */
export function buildFallbackBalance(input: FallbackBalanceInput): BookingBalance {
  const paid = roundToCents(sumSuccessfulPayments(input.payments));
  const open = input.isCancelled ? 0 : Math.max(0, roundToCents(input.totalAmount - paid));
  return {
    total_amount: input.totalAmount,
    received: paid,
    refunded: 0,
    refund_pending: 0,
    net_paid: paid,
    balance: open,
  };
}

/** The backend balance when present and complete, otherwise the fallback. */
export function resolveBookingBalance(
  raw: unknown,
  fallback: FallbackBalanceInput,
): BookingBalance {
  return parseBookingBalance(raw) ?? buildFallbackBalance(fallback);
}

export interface BalanceSummary {
  total: number;
  paid: number;
  refunded: number;
  /** Amount still to pay; 0 when nothing is open or the booking is in credit. */
  outstanding: number;
  /** Absolute credit (tegoed); 0 when the booking is not in credit. */
  credit: number;
}

export function summarizeBalance(balance: BookingBalance): BalanceSummary {
  return {
    total: balance.total_amount,
    paid: balance.net_paid,
    refunded: roundToCents(balance.refunded + balance.refund_pending),
    outstanding: Math.max(0, balance.balance),
    credit: balance.balance < 0 ? Math.abs(balance.balance) : 0,
  };
}

// "+ Betaling" and payment links only make sense while something is open.
export function canRegisterPayment(balanceAmount: number): boolean {
  return balanceAmount > 0;
}

/**
 * Summary for pages that only display the money position (success / cancel):
 * without a readable balance nothing is shown as paid.
 */
export function summarizeBalanceOrUnpaid(
  balance: BookingBalance | null | undefined,
  totalAmount: number,
): BalanceSummary {
  return summarizeBalance(
    balance ?? {
      total_amount: totalAmount,
      received: 0,
      refunded: 0,
      refund_pending: 0,
      net_paid: 0,
      balance: totalAmount,
    },
  );
}
