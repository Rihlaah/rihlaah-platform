'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { resendBookingCompletionEmail as resendCompletion } from '@/lib/services/booking/completion-email-service';
import { sendManualPaymentReminder as sendReminder } from '@/lib/services/booking/payment-reminder-service';
import { saveRoomChoices } from '@/lib/services/booking/room-choices-service';

import type { RoomChoiceChange } from '@/lib/services/booking/room-choices-view';

export async function resendBookingCompletionEmail(bookingId: string) {
  return resendCompletion(bookingId, await getRequestTranslator('bookings.actions'));
}

export async function sendManualPaymentReminder(bookingId: string, deadline: string) {
  const translate = await getRequestTranslator('bookings.actions');
  return sendReminder({ bookingId, deadline, translate });
}

/** Card #865: saves who sleeps in which booked room; nobody who has a room is moved. */
export async function setBookingRoomChoices(bookingId: string, choices: RoomChoiceChange[]) {
  const translate = await getRequestTranslator('bookings.detail.rooms.errors');
  return saveRoomChoices({ bookingId, choices, translate });
}
