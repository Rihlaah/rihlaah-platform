'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { resendBookingCompletionEmail as resendCompletion } from '@/lib/services/booking/completion-email-service';
import { sendManualPaymentReminder as sendReminder } from '@/lib/services/booking/payment-reminder-service';
import { saveRoomChoices } from '@/lib/services/booking/room-choices-service';
import {
  linkBookings,
  searchLinkableBookings,
  setRoomUnlinked,
  unlinkBooking,
} from '@/lib/services/booking/room-links-service';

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

function roomLinkErrors() {
  return getRequestTranslator('bookings.detail.roomLinks.errors');
}

/** Card #867: keeps the rooms of two bookings (and of their groups) close together. */
export async function linkBookingsAction(bookingId: string, otherBookingId: string) {
  return linkBookings({ bookingId, otherBookingId, translate: await roomLinkErrors() });
}

/** Card #867: takes one booking out of its group; the others stay linked. */
export async function unlinkBookingAction(bookingId: string) {
  return unlinkBooking({ bookingId, translate: await roomLinkErrors() });
}

/** Card #867: whether the rooms of these persons get a letter on the room list. */
export async function setRoomUnlinkedAction(
  bookingId: string,
  bookingPilgrimIds: string[],
  unlinked: boolean,
) {
  const translate = await roomLinkErrors();
  return setRoomUnlinked({ bookingId, bookingPilgrimIds, unlinked, translate });
}

/** Card #867: bookings of the same trip that can be linked to this one. */
export async function searchLinkableBookingsAction(bookingId: string, query: string) {
  return searchLinkableBookings({ bookingId, query, translate: await roomLinkErrors() });
}
