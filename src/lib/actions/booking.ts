'use server';

import { resendBookingCompletionEmail as resendCompletion } from '@/lib/services/booking/completion-email-service';
import { sendManualPaymentReminder as sendReminder } from '@/lib/services/booking/payment-reminder-service';

export async function resendBookingCompletionEmail(bookingId: string) {
  return resendCompletion(bookingId);
}

export async function sendManualPaymentReminder(bookingId: string, deadline: string) {
  return sendReminder({ bookingId, deadline });
}
