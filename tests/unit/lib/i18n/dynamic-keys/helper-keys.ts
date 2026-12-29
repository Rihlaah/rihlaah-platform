import {
  bookingRowPaymentStatusKey,
  bookingStatusKey,
  paymentMethodKey,
  paymentStatusKey,
  paymentTypeKey,
} from '@/lib/utils/booking-label-keys';
import { mollieConnectReasonKey } from '@/lib/utils/mollie-connect-error-copy';
import { entityStatusKey, supportLevelKey } from '@/lib/utils/organization-labels';
import { detailStatusKey } from '@/lib/utils/pilgrim-detail-labels';
import { stripeConnectErrorKey } from '@/lib/utils/stripe-connect-copy';

// Card #703: the stored values a label helper is asked about, and what each helper answers.

export const STORED_VALUES = [
  ...['pending', 'initiated', 'requires_action', 'queued', 'paid', 'succeeded', 'failed'],
  ...['expired', 'refund_pending', 'refunded', 'cancelled', 'canceled', 'confirmed', 'unpaid'],
  ...['awaiting_payment', 'deposit_paid', 'overpaid', 'partially_refunded', 'active', 'inactive'],
  ...['invited', 'trial', 'none', 'email', 'email_support', 'priority', 'priority_support'],
  ...['phone', 'phone_support', 'cash', 'contant', 'bank_transfer', 'ideal', 'card', 'creditcard'],
  ...['credit_card', 'bancontact', 'link', 'payment_link', 'online', 'stripe', 'mollie'],
  ...['imported', 'other', 'deposit', 'remainder', 'full', 'refund', 'session', 'denied'],
  ...['state', 'exchange', 'no_profile', 'user', 'bogus', ''],
];

export type KeyHelper = (value: string | null) => string;

export const KEY_HELPERS: Record<string, KeyHelper> = {
  entityStatusKey,
  supportLevelKey,
  paymentStatusKey,
  bookingStatusKey,
  bookingRowPaymentStatusKey,
  paymentMethodKey,
  paymentTypeKey: (value) => paymentTypeKey(value ?? ''),
  detailStatusKey,
  stripeConnectErrorKey,
  mollieConnectReasonKey,
};

/** Every distinct key a helper answers for the stored values (and for null). */
export function answersOf(helper: KeyHelper): string[] {
  return [...new Set([null, ...STORED_VALUES].map((value) => helper(value)))];
}
