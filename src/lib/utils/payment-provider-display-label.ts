import { ONLINE_PAYMENT_LABEL } from '@/lib/utils/payment-method-options';

// Dutch label for a stored payment provider value in organizer-facing views.
export function formatPaymentProvider(provider: string | null | undefined): string {
  if (!provider) {
    return '-';
  }
  const normalized = provider.toLowerCase().trim();
  switch (normalized) {
    case 'online':
      return ONLINE_PAYMENT_LABEL;
    case 'ideal':
      return 'iDEAL';
    case 'bancontact':
      return 'Bancontact';
    case 'creditcard':
    case 'credit_card':
    case 'card':
      return 'Creditcard';
    case 'cash':
    case 'contant':
      return 'Contant';
    default:
      return provider.charAt(0).toUpperCase() + provider.slice(1).toLowerCase();
  }
}
