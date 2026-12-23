/**
 * Card #803: bookings with hotel upgrades that are not assigned to a pilgrim yet. The organizer is
 * warned about them before an automatic run, because an unassigned upgrade leaves the whole
 * booking in the standard hotel.
 */

export interface UnassignedHotelUpgradeBooking {
  bookingId: string;
  bookingNumber: string;
  /** The upgrade hotel the unassigned extras point at. */
  accommodationId: string;
  unassignedCount: number;
}

/**
 * STUB: the backend has no report for this yet, so no booking is returned and no warning shows.
 * Replace the body with the backend call once it exists.
 */
export async function fetchBookingsWithUnassignedHotelUpgrades(
  _tripId: string,
): Promise<UnassignedHotelUpgradeBooking[]> {
  return [];
}
