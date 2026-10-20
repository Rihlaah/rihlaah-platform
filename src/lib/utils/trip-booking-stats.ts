interface StatsBooking {
  booking_status?: string | null;
  total_amount?: number | string | null;
  pilgrims_count?: number | null;
  booking_pilgrims?: unknown[] | null;
}

export interface ConfirmedBookingSummary<TBooking> {
  totalBookings: number;
  totalPilgrims: number;
  totalRevenue: number;
  countedBookings: TBooking[];
}

function countPilgrims(booking: StatsBooking): number {
  return Array.isArray(booking.booking_pilgrims)
    ? booking.booking_pilgrims.length
    : booking.pilgrims_count || 0;
}

/**
 * Trip statistics count confirmed bookings only, the same set the trip header
 * ("Pelgrims (n)") reflects: pending bookings are not part of the trip yet.
 */
export function summarizeConfirmedBookings<TBooking extends StatsBooking>(
  bookings: TBooking[],
): ConfirmedBookingSummary<TBooking> {
  const countedBookings = bookings.filter((booking) => booking.booking_status === 'confirmed');
  return {
    totalBookings: countedBookings.length,
    totalPilgrims: countedBookings.reduce((sum, booking) => sum + countPilgrims(booking), 0),
    totalRevenue: countedBookings.reduce(
      (sum, booking) => sum + (Number(booking.total_amount) || 0),
      0,
    ),
    countedBookings,
  };
}
