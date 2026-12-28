// Catalog keys (namespace `bookings`, under `labels.`) for the stored booking, payment and payment-method
// values. Card #703: the Dutch words stay those of `payment-labels.ts`; a test compares them. A value that
// is not in a map gets the `unknown` key, exactly as the Dutch helpers answer "Onbekend".

type SlugMap = Record<string, string>;

const PAYMENT_STATUS_SLUGS: SlugMap = {
  pending: 'pending',
  initiated: 'initiated',
  requires_action: 'pending',
  queued: 'queued',
  paid: 'paid',
  succeeded: 'paid',
  failed: 'failed',
  expired: 'expired',
  refund_pending: 'refundPending',
  refunded: 'refunded',
  cancelled: 'cancelled',
  canceled: 'cancelled',
};

const BOOKING_PAYMENT_STATUS_SLUGS: SlugMap = {
  unpaid: 'unpaid',
  awaiting_payment: 'unpaid',
  deposit_paid: 'depositPaid',
  paid: 'paid',
  overpaid: 'overpaid',
  failed: 'failed',
  partially_refunded: 'partiallyRefunded',
  refunded: 'refunded',
};

const BOOKING_STATUS_SLUGS: SlugMap = {
  pending: 'pending',
  confirmed: 'confirmed',
  cancelled: 'cancelled',
};

const PAYMENT_METHOD_SLUGS: SlugMap = {
  cash: 'cash',
  contant: 'cash',
  bank_transfer: 'bankTransfer',
  ideal: 'ideal',
  card: 'card',
  creditcard: 'card',
  credit_card: 'card',
  bancontact: 'bancontact',
  link: 'paymentLink',
  payment_link: 'paymentLink',
  online: 'online',
  stripe: 'stripe',
  mollie: 'mollie',
  imported: 'imported',
  other: 'other',
};

const PAYMENT_TYPE_SLUGS: SlugMap = {
  deposit: 'deposit',
  remainder: 'remainder',
  full: 'full',
  refund: 'refund',
};

function normalise(value: string | null | undefined): string {
  return (value ?? '').toString().trim().toLowerCase();
}

function statusKey(slugs: SlugMap, value: string | null | undefined): string {
  return `labels.status.${slugs[normalise(value)] ?? 'unknown'}`;
}

/** Key for `paymentStatusLabel` (a payment row). */
export function paymentStatusKey(value: string | null | undefined): string {
  return statusKey(PAYMENT_STATUS_SLUGS, value);
}

/** Key for `bookingStatusLabel`. */
export function bookingStatusKey(value: string | null | undefined): string {
  return statusKey(BOOKING_STATUS_SLUGS, value);
}

/** Key for `bookingRowPaymentStatusLabel` and `getBookingPaymentStatusLabel` (a booking's payment status). */
export function bookingRowPaymentStatusKey(value: string | null | undefined): string {
  const key = normalise(value);
  return BOOKING_PAYMENT_STATUS_SLUGS[key]
    ? statusKey(BOOKING_PAYMENT_STATUS_SLUGS, key)
    : paymentStatusKey(key);
}

/** Key for `paymentMethodLabel`. */
export function paymentMethodKey(value: string | null | undefined): string {
  return `labels.paymentMethod.${PAYMENT_METHOD_SLUGS[normalise(value)] ?? 'unknown'}`;
}

/** Key for `getPaymentTypeLabel` (the stored value is matched as is, as the Dutch helper does). */
export function paymentTypeKey(paymentType: string): string {
  return `labels.paymentType.${PAYMENT_TYPE_SLUGS[paymentType] ?? 'unknown'}`;
}
