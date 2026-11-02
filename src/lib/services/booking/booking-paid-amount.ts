// What the pilgrim has actually paid so far, from the booking's
// payment_status (paid -> total, deposit_paid -> deposit, else nothing).
// Moved verbatim out of BookingSuccessPage.tsx so the success and cancel
// pages report the same "Betaald" amount.

export interface PaidAmountSource {
  total_amount: number | null;
  deposit_amount: number | null;
  payment_status: string | null;
}

export function calculatePaidAmount(booking: PaidAmountSource): number {
  const totalAmount = booking.total_amount || 0;
  const depositAmount = booking.deposit_amount || 0;

  if (booking.payment_status === 'paid') {
    return totalAmount;
  }
  if (booking.payment_status === 'deposit_paid') {
    return depositAmount;
  }
  return 0;
}
