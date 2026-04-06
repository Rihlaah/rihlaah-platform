const CASH_IDENTIFIERS = ['cash', 'Contant betalen op kantoor'];

export function normalizePaymentMethod(paymentMethod: string): string {
  if (paymentMethod === 'deposit') {
    return 'deposit';
  }
  return 'full';
}

export function isCashPayment(paymentProvider: string | null | undefined): boolean {
  if (!paymentProvider) {
    return false;
  }
  return (
    CASH_IDENTIFIERS.includes(paymentProvider) || paymentProvider.toLowerCase().includes('contant')
  );
}
