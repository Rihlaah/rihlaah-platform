'use server';

import { loadRoomOfferOfToken } from '@/lib/services/booking/completion-room-offer';

import type { RoomOffer } from '@/lib/services/booking/complete-profile-rooms';

/** Card #865: the rooms of this link as they are now; null when they cannot be read. */
export async function reloadRoomOfferAction(token: string): Promise<RoomOffer | null> {
  if (typeof token !== 'string' || !token) {
    return null;
  }
  try {
    return await loadRoomOfferOfToken(token);
  } catch (error) {
    console.error('[complete-profile] could not reload the booked rooms', error);
    return null;
  }
}
