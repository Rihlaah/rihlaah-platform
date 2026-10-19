// Dutch display label for a booking's payment method/provider, shown in the
// booking overview of the success and cancel pages. Moved verbatim out of
// BookingSuccessPage.tsx so both pages label payments the same way.

export interface PaymentMethodSource {
  payment_method: string | null;
  payment_provider: string | null;
}

const PAYMENT_METHOD_MAP: Record<string, string> = {
  full: 'Volledig betaald',
  deposit: 'Aanbetaling',
  cash: 'Contant betalen op kantoor',
  // Stripe orgs: Checkout shows the methods enabled on the connected account.
  online: 'Online betalen',
  ideal: 'iDEAL',
  bancontact: 'Bancontact',
  credit_card: 'Creditcard',
  // Mollie's method key (card #309).
  creditcard: 'Creditcard',
  credit_debit: 'Creditcard',
  card: 'Creditcard',
  sofort: 'Sofort',
  giropay: 'Giropay',
  eps: 'EPS',
  p24: 'Przelewy24',
  sepa_debit: 'SEPA Direct Debit',
};

export function formatPaymentMethod(paymentMethod: string | null): string {
  if (!paymentMethod) {
    return 'Onbekend';
  }

  const method = paymentMethod.toLowerCase();
  if (PAYMENT_METHOD_MAP[method]) {
    return PAYMENT_METHOD_MAP[method];
  }

  for (const [key, value] of Object.entries(PAYMENT_METHOD_MAP)) {
    if (method.includes(key)) {
      return value;
    }
  }

  return paymentMethod.charAt(0).toUpperCase() + paymentMethod.slice(1);
}

export function resolveDisplayPaymentMethod(booking: PaymentMethodSource, method?: string): string {
  if (method === 'cash') {
    return 'Contant betalen op kantoor';
  }

  return booking.payment_provider
    ? formatPaymentMethod(booking.payment_provider)
    : formatPaymentMethod(booking.payment_method);
}
