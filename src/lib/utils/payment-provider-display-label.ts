import { paymentMethodLabel } from '@/lib/utils/payment-labels';

// Dutch label for a stored payment provider value in organizer-facing views.
export function formatPaymentProvider(provider: string | null | undefined): string {
  if (!provider) {
    return '-';
  }
  return paymentMethodLabel(provider);
}
