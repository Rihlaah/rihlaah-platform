import { normalizePaymentProviderKey } from '@/lib/utils/payment-provider-key';

export type MollieMethod = 'ideal' | 'bancontact' | 'creditcard';

// Maps a booking's persisted payment_provider (any synonym) to the Mollie
// `method` parameter. Cash and unknown values return null: the payment is
// then created without a method and Mollie shows its own method picker.
const MOLLIE_METHODS: Record<string, MollieMethod> = {
  ideal: 'ideal',
  bancontact: 'bancontact',
  creditcard: 'creditcard',
};

export function toMollieMethod(paymentProvider: string | null | undefined): MollieMethod | null {
  return MOLLIE_METHODS[normalizePaymentProviderKey(paymentProvider)] ?? null;
}
