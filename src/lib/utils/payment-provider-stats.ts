interface BookingWithProvider {
  payment_provider: string | null;
}

// Counts the bookings whose stored payment_provider contains any of the keys.
export function countBookingsWithProvider(
  bookings: BookingWithProvider[],
  matchKeys: string[],
): number {
  return bookings.filter((booking) => {
    const provider = (booking.payment_provider ?? '').toLowerCase();
    return matchKeys.some((matchKey) => provider.includes(matchKey));
  }).length;
}
