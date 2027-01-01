/**
 * Card #867: bookings whose rooms must be close together on the room list. A
 * link never means sharing a room.
 */
export interface LinkedBooking {
  booking_id: string;
  booking_number: string;
  main_booker_name: string;
}

/** The OTHER bookings of the group a booking is in. */
export interface RoomLinks {
  group_id: string;
  bookings: LinkedBooking[];
}

/** A search result of `rpc_search_linkable_bookings`. */
export interface LinkableBooking extends LinkedBooking {
  /** Set when that booking is already in another group: linking merges both. */
  group_id: string | null;
}
