'use server';

import { linkBadgesByPilgrim } from '@/lib/services/room-assignment/booking-links';
import { fetchLinkedBookings } from '@/lib/services/room-assignment/booking-links-fetch-service';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';

import type { BookingLinkBadges } from '@/lib/services/room-assignment/booking-links';

/**
 * Card #867: the "Gekoppeld" badges of the kamerindeling page, per pilgrim of the trip. Only for an
 * organizer of the trip's organization (or an admin through a grant); anyone else gets none.
 */
export async function getRoomBookingLinksAction(tripId: string): Promise<BookingLinkBadges> {
  try {
    await assertTripOwnership(tripId);
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return {};
    }
    throw error;
  }
  return linkBadgesByPilgrim(await fetchLinkedBookings(tripId));
}
