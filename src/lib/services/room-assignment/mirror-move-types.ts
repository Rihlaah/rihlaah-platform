/** Card #866: a move by hand that also applies to the other hotels. Shared by server and page. */

/** `unchanged`: the hotel already had the situation of the move. */
export type MirrorMoveStatus = 'moved' | 'unchanged' | 'not_possible';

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
