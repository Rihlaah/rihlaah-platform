import { BookingConflictError } from '@/lib/services/booking/booking-errors';

// Copy sheet (DECISIONS §B). A BookingConflictError, so the shared mapper
// already answers 409 with the Dutch text; `code` is there for the envelope.
const CHECKOUT_CONFLICT_MESSAGES = {
  PAYMENT_ALREADY_COMPLETED: 'Deze betaling is al voldaan.',
  BOOKING_NOT_PENDING: 'Deze boeking kan niet meer betaald worden.',
  // UC-CHAOS-031: a parallel call for the same booking is starting the payment.
  CHECKOUT_IN_PROGRESS: 'De betaling wordt al gestart. Probeer het over enkele seconden opnieuw.',
} as const;

export type CheckoutConflictCode = keyof typeof CHECKOUT_CONFLICT_MESSAGES;

export class CheckoutConflictError extends BookingConflictError {
  readonly code: CheckoutConflictCode;

  constructor(code: CheckoutConflictCode) {
    super(CHECKOUT_CONFLICT_MESSAGES[code]);
    this.name = 'CheckoutConflictError';
    this.code = code;
  }
}
