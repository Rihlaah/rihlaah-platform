// Display label for a booking's payment method/provider, shown in the
// booking overview of the success and cancel pages. Moved verbatim out of
// BookingSuccessPage.tsx so both pages label payments the same way.
// Card #703: the label comes from the `public.paymentMethods` catalog; without
// a translator it is the Dutch one (organizer statistics, custom templates).

import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

export interface PaymentMethodSource {
  payment_method: string | null;
  payment_provider: string | null;
}

const dutchLabels = dutchText('public.paymentMethods');

// Stored value -> catalog key.
const PAYMENT_METHOD_KEYS: Record<string, string> = {
  full: 'full',
  deposit: 'deposit',
  cash: 'cash',
  // Stripe orgs: Checkout shows the methods enabled on the connected account.
  online: 'online',
  ideal: 'ideal',
  bancontact: 'bancontact',
  credit_card: 'creditCard',
  // Mollie's method key (card #309).
  creditcard: 'creditCard',
  credit_debit: 'creditCard',
  card: 'creditCard',
  sofort: 'sofort',
  giropay: 'giropay',
  eps: 'eps',
  p24: 'p24',
  sepa_debit: 'sepaDebit',
};

export function formatPaymentMethod(
  paymentMethod: string | null,
  labels: Translate = dutchLabels,
): string {
  if (!paymentMethod) {
    return labels('unknown');
  }

  const method = paymentMethod.toLowerCase();
  if (PAYMENT_METHOD_KEYS[method]) {
    return labels(PAYMENT_METHOD_KEYS[method]);
  }

  for (const [key, labelKey] of Object.entries(PAYMENT_METHOD_KEYS)) {
    if (method.includes(key)) {
      return labels(labelKey);
    }
  }

  return paymentMethod.charAt(0).toUpperCase() + paymentMethod.slice(1);
}

export function resolveDisplayPaymentMethod(
  booking: PaymentMethodSource,
  method?: string,
  labels: Translate = dutchLabels,
): string {
  if (method === 'cash') {
    return labels('cash');
  }

  return booking.payment_provider
    ? formatPaymentMethod(booking.payment_provider, labels)
    : formatPaymentMethod(booking.payment_method, labels);
}
