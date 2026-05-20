'use server';

import { sendBookingCancellationEmail as sendCancellation } from '@/lib/services/booking/cancellation-email-service';
import { resendBookingCompletionEmail as resendCompletion } from '@/lib/services/booking/completion-email-service';
import { sendManualPaymentReminder as sendReminder } from '@/lib/services/booking/payment-reminder-service';

import type { RefundDetails } from '@/emails/BookingCancellationEmail';

export async function resendBookingCompletionEmail(bookingId: string) {
  return resendCompletion(bookingId);
}

export async function sendBookingCancellationEmail(
  bookingId: string,
  refundDetails: RefundDetails,
) {
  return sendCancellation({ bookingId, refundDetails });
}

export async function sendManualPaymentReminder(bookingId: string, deadline: string) {
  return sendReminder({ bookingId, deadline });
}
