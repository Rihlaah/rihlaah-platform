// Card #826: the deposit of a booking while a payment is being registered. The backend decides
// (#820); this only shows beforehand what it will do.

export interface DepositPosition {
  /** `required_deposit_amount`, also for a booking that is paid in full. */
  threshold: number;
  /** Received minus refunded, before the payment that is being registered. */
  netPaid: number;
}

const toCents = (amount: number): number => Math.round(amount * 100);

export function reachesDeposit({ threshold, netPaid }: DepositPosition, payment: string): boolean {
  const amount = Number.parseFloat(payment);
  return Number.isFinite(amount) && toCents(netPaid + amount) >= toCents(threshold);
}

/** What goes to the backend: ticked by hand, or reached by this payment. */
export function depositIsMet(
  deposit: DepositPosition | null,
  payment: string,
  ticked: boolean,
): boolean {
  return deposit !== null && (ticked || reachesDeposit(deposit, payment));
}
