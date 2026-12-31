/**
 * Card #867: which pilgrims belong to linked bookings, for the badge on the kamerindeling page.
 * A link is about rooms close together on the room list; the automatic assignment never reads it.
 */

export interface LinkedBooking {
  bookingNumber: string;
  groupId: string;
  pilgrimIds: string[];
}

export interface BookingLinkBadgeData {
  /** 1, 2, … in the trip, ordered by the lowest booking number of each group. */
  groupNumber: number;
  /** Every booking of the group. */
  bookingNumbers: string[];
}

export type BookingLinkBadges = Record<string, BookingLinkBadgeData>;

const byBookingNumber = (left: string, right: string) =>
  left.localeCompare(right, 'en', { numeric: true });

/** The groups in badge order: sorting the bookings first orders them by their lowest number. */
function groupsInOrder(bookings: LinkedBooking[]): LinkedBooking[][] {
  const groups = new Map<string, LinkedBooking[]>();
  const sorted = [...bookings].sort((left, right) =>
    byBookingNumber(left.bookingNumber, right.bookingNumber),
  );
  for (const booking of sorted) {
    groups.set(booking.groupId, [...(groups.get(booking.groupId) ?? []), booking]);
  }
  return [...groups.values()];
}

/** pilgrim id -> badge. Somebody in two linked bookings keeps the group with the lowest number. */
export function linkBadgesByPilgrim(bookings: LinkedBooking[]): BookingLinkBadges {
  const badges: BookingLinkBadges = {};
  groupsInOrder(bookings).forEach((group, index) => {
    const bookingNumbers = group.map((booking) => booking.bookingNumber);
    for (const pilgrimId of group.flatMap((booking) => booking.pilgrimIds)) {
      badges[pilgrimId] ??= { groupNumber: index + 1, bookingNumbers };
    }
  });
  return badges;
}
