'use server';

import { fetchTripHotels } from '@/lib/repositories/hotel-stay-repository';
import {
  fetchBookingsWithUnassignedHotelUpgrades,
  fetchMainBookerLastNames,
  type UnassignedHotelUpgradeBooking,
} from '@/lib/repositories/hotel-upgrade-report-repository';
import { findUpgradeStayId, type UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import {
  fetchKeptPilgrims,
  type KeptPilgrimName,
} from '@/lib/services/room-assignment/room-assignment-service';
import { fetchUpgradeStay } from '@/lib/services/room-assignment/upgrade-stay-fetch-service';
import { assertAccommodationOwnership } from '@/lib/services/trip/trip-auth-guard';

/**
 * Card #803: what the side-by-side page of a stay reads on the server. Every action first checks
 * that the caller organizes the accommodation's trip.
 */

export async function getUpgradeStayAction(
  accommodationId: string,
  tripId: string,
): Promise<UpgradeStay | null> {
  await assertAccommodationOwnership(accommodationId, tripId);
  return fetchUpgradeStay(accommodationId, tripId);
}

export async function getKeptPilgrimsAction(
  accommodationId: string,
  tripId: string,
): Promise<KeptPilgrimName[]> {
  await assertAccommodationOwnership(accommodationId, tripId);
  return fetchKeptPilgrims(accommodationId, tripId);
}

export type UnassignedUpgradeWarning = UnassignedHotelUpgradeBooking & {
  familyName: string | null;
};

/** The bookings whose upgrade to a hotel of this stay has no pilgrim yet. */
export async function getUnassignedUpgradesAction(
  accommodationId: string,
  tripId: string,
): Promise<UnassignedUpgradeWarning[]> {
  await assertAccommodationOwnership(accommodationId, tripId);
  const [hotels, bookings] = await Promise.all([
    fetchTripHotels(tripId),
    fetchBookingsWithUnassignedHotelUpgrades(tripId),
  ]);
  const stayId = findUpgradeStayId(hotels, accommodationId);
  const upgradeIds = new Set(
    hotels.filter((hotel) => stayId && hotel.upgradeOfId === stayId).map((hotel) => hotel.id),
  );
  const ofThisStay = bookings.filter((booking) => upgradeIds.has(booking.accommodationId));
  const names = await fetchMainBookerLastNames(ofThisStay.map((booking) => booking.bookingId));
  return ofThisStay.map((booking) => ({
    ...booking,
    familyName: names.get(booking.bookingId) ?? null,
  }));
}
