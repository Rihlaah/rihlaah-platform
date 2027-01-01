/** Card #866: a move by hand that also applies to the other hotels. Shared by server and page. */

/**
 * `unchanged`: the hotel already had the situation of the move. `skipped_not_assigned`: no pilgrim
 * has a room in the hotel yet, so the move is not copied there and the page does not mention it.
 */
export type MirrorMoveStatus = 'moved' | 'unchanged' | 'not_possible' | 'skipped_not_assigned';

export interface MirrorMoveResult {
  accommodationId: string;
  hotelName: string;
  status: MirrorMoveStatus;
  /** Only with `not_possible`: why this hotel did not follow. */
  reason?: string;
}

export interface MirrorMoveOutcome {
  /** One hotel per other city of the trip, the earliest check-in first. */
  hotels: MirrorMoveResult[];
  /** Why nothing was tried in any hotel, for example an archived trip. */
  error?: string;
}
