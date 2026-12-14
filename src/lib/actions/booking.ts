'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { resendBookingCompletionEmail as resendCompletion } from '@/lib/services/booking/completion-email-service';
import { sendManualPaymentReminder as sendReminder } from '@/lib/services/booking/payment-reminder-service';

export async function resendBookingCompletionEmail(bookingId: string) {
  return resendCompletion(bookingId, await getRequestTranslator('bookings.actions'));
}

export async function sendManualPaymentReminder(bookingId: string, deadline: string) {
  const translate = await getRequestTranslator('bookings.actions');
  return sendReminder({ bookingId, deadline, translate });
}
