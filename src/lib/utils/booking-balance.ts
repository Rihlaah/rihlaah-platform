// Outstanding balance of a booking: never negative, and zero once cancelled.

export interface BookingBalanceInput {
  totalAmount: number;
  paidAmount: number;
  isCancelled: boolean;
}

export function computeOutstandingBalance(input: BookingBalanceInput): number {
  if (input.isCancelled) {
    return 0;
  }
  return Math.max(0, roundToCents(input.totalAmount - input.paidAmount));
}

// "+ Betaling" and payment links only make sense while something is open.
export function canRegisterPayment(outstandingAmount: number): boolean {
  return outstandingAmount > 0;
}

function roundToCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}
