// Card #771/#773: `status_reason` holds either one of these codes of the database or the words the
// organiser typed when changing the status.

const REASON_KEYS: Record<string, string> = {
  customer: 'customer',
  wrong_trip: 'wrongTrip',
  dropped_out: 'droppedOut',
  trip_deleted: 'tripDeleted',
  pilgrim_deleted: 'pilgrimDeleted',
};

/**
 * The message key (under `hajj.dashboard.reason`) of one of the database's codes. Null for any
 * other value: those are the organiser's own words and are shown as typed.
 */
export function statusReasonKeyOf(reason: string): string | null {
  return Object.hasOwn(REASON_KEYS, reason) ? REASON_KEYS[reason] : null;
}
