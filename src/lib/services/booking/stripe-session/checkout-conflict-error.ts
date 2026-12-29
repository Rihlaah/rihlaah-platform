import { BookingConflictError, type LocalizedMessage } from '@/lib/services/booking/booking-errors';

// Copy sheet (DECISIONS §B). A BookingConflictError, so the shared mapper
// already answers 409; `code` is there for the envelope. Card #703: each text is
// a catalog key, answered in the language of the request (Dutch stays the text
// on the error itself, for logs).
const CHECKOUT_CONFLICT_MESSAGES = {
  PAYMENT_ALREADY_COMPLETED: { key: 'bookings.apiErrors.PAYMENT_ALREADY_COMPLETED' },
  BOOKING_NOT_PENDING: { key: 'bookings.apiErrors.BOOKING_NOT_PENDING' },
  // UC-CHAOS-031: a parallel call for the same booking is starting the payment.
  CHECKOUT_IN_PROGRESS: { key: 'public.apiMessages.checkoutInProgress' },
} as const satisfies Record<string, LocalizedMessage>;

export type CheckoutConflictCode = keyof typeof CHECKOUT_CONFLICT_MESSAGES;

export class CheckoutConflictError extends BookingConflictError {
  readonly code: CheckoutConflictCode;

  constructor(code: CheckoutConflictCode) {
    super(CHECKOUT_CONFLICT_MESSAGES[code]);
    this.name = 'CheckoutConflictError';
    this.code = code;
  }
}
