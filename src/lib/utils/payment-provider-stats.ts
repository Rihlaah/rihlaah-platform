import { formatPaymentMethod } from '@/lib/utils/payment-method-label';
import { normalizePaymentProviderKey } from '@/lib/utils/payment-provider-key';

interface BookingWithProvider {
  payment_provider: string | null;
}

// Counts the bookings whose stored payment_provider contains any of the keys.
export function countBookingsWithProvider(
  bookings: BookingWithProvider[],
  matchKeys: string[],
): number {
  return bookings.filter((booking) => {
    const provider = (booking.payment_provider ?? '').toLowerCase();
    return matchKeys.some((matchKey) => provider.includes(matchKey));
  }).length;
}

export interface DescribedProvider {
  label: string;
  matchKeys: string[];
}

// Dutch label + booking match keys for an enabled provider key that has no
// dedicated analytics config (e.g. the raw "credit_card" key).
export function describeUnconfiguredProvider(key: string): DescribedProvider {
  const normalized = normalizePaymentProviderKey(key);
  const matchKeys = normalized === 'creditcard' ? ['creditcard', 'credit'] : [key];
  return { label: formatPaymentMethod(key), matchKeys };
}
