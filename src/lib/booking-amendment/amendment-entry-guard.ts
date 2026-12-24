import { type AmendmentText, DUTCH_AMENDMENT_TEXT } from './amendment-text';

/** The booking-detail fields the "Boeking wijzigen" button decides on. */
export interface AmendableBooking {
  booking_status: string;
}

/**
 * Card #646 §1, #814: why the booking cannot be amended, or null when it can.
 * Only a cancelled booking is closed; the dates and status of the trip do not
 * matter (same rule as the server).
 */
export function amendmentBlockReason(
  booking: AmendableBooking,
  text: AmendmentText = DUTCH_AMENDMENT_TEXT,
): string | null {
  return booking.booking_status === 'cancelled'
    ? text.translate('messages.bookingCancelled')
    : null;
}
